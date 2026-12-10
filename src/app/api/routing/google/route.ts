import { NextRequest, NextResponse } from "next/server";

interface GoogleRoutingRequest {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  apiKey: string;
}

/**
 * Decodifica Google Encoded Polyline para array de [lat, lng].
 */
function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push([lat / 1e5, lng / 1e5]);
  }

  return points;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as GoogleRoutingRequest;
    const { origin, destination, apiKey } = body;

    if (!apiKey || !origin || !destination) {
      return NextResponse.json(
        { error: "Parâmetros inválidos" },
        { status: 400 }
      );
    }

    // 1. Tenta Google Routes API v2 com trânsito ao vivo (TRAFFIC_AWARE) + geometria
    try {
      const routesRes = await fetch(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
              "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
          },
          body: JSON.stringify({
            origin: {
              location: {
                latLng: { latitude: origin.lat, longitude: origin.lng },
              },
            },
            destination: {
              location: {
                latLng: {
                  latitude: destination.lat,
                  longitude: destination.lng,
                },
              },
            },
            travelMode: "DRIVE",
            routingPreference: "TRAFFIC_AWARE",
          }),
          signal: AbortSignal.timeout(5000),
        }
      );

      if (routesRes.ok) {
        const data = await routesRes.json();
        const route = data?.routes?.[0];
        if (route && route.distanceMeters && route.duration) {
          const seconds = parseInt(String(route.duration).replace("s", ""), 10);
          const distanciaKm = Math.round((route.distanceMeters / 1000) * 10) / 10;
          const tempoMinutos = Math.max(3, Math.round(seconds / 60));
          const encoded = route.polyline?.encodedPolyline;
          const geometria = encoded ? decodePolyline(encoded) : undefined;

          return NextResponse.json({
            distanciaKm,
            tempoMinutos,
            geometria,
            fonte: "google_live",
          });
        }
      }
    } catch {
      // Continua para Distance Matrix
    }

    // 2. Fallback para Google Distance Matrix API com departure_time=now
    const dmUrl = new URL(
      "https://maps.googleapis.com/maps/api/distancematrix/json"
    );
    dmUrl.searchParams.set("origins", `${origin.lat},${origin.lng}`);
    dmUrl.searchParams.set(
      "destinations",
      `${destination.lat},${destination.lng}`
    );
    dmUrl.searchParams.set("departure_time", "now");
    dmUrl.searchParams.set("mode", "driving");
    dmUrl.searchParams.set("key", apiKey);

    const dmRes = await fetch(dmUrl.toString(), {
      signal: AbortSignal.timeout(5000),
    });

    if (dmRes.ok) {
      const dmData = await dmRes.json();
      const element = dmData?.rows?.[0]?.elements?.[0];
      if (element?.status === "OK") {
        const distanciaKm =
          Math.round((element.distance.value / 1000) * 10) / 10;
        const durationSec =
          element.duration_in_traffic?.value ?? element.duration.value;
        const tempoMinutos = Math.max(3, Math.round(durationSec / 60));

        return NextResponse.json({
          distanciaKm,
          tempoMinutos,
          fonte: "google_live",
        });
      }
    }

    return NextResponse.json(
      { error: "Não foi possível consultar o Google Maps" },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      { error: "Erro ao consultar rotas do Google Maps" },
      { status: 500 }
    );
  }
}
