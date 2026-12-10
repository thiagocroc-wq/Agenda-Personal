import { NextRequest, NextResponse } from "next/server";

export interface PlaceSearchResult {
  nome: string;
  endereco: string;
  latitude: number;
  longitude: number;
  fonte: "google" | "osm";
  distanciaKm?: number;
}

interface SearchRequestBody {
  query?: string;
  apiKey?: string;
  userLat?: number;
  userLng?: number;
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function sortAndFilterByDistance(
  results: PlaceSearchResult[],
  userLat?: number,
  userLng?: number
): PlaceSearchResult[] {
  if (
    typeof userLat !== "number" ||
    typeof userLng !== "number" ||
    !Number.isFinite(userLat) ||
    !Number.isFinite(userLng)
  ) {
    return results.slice(0, 5);
  }

  const withDistance = results
    .map((item) => ({
      ...item,
      distanciaKm:
        Math.round(haversineKm(userLat, userLng, item.latitude, item.longitude) * 100) /
        100,
    }))
    .sort((a, b) => (a.distanciaKm ?? 0) - (b.distanciaKm ?? 0));

  const within100Km = withDistance.filter((item) => (item.distanciaKm ?? 0) <= 100);
  if (within100Km.length > 0) {
    return within100Km.slice(0, 5);
  }

  return withDistance.slice(0, 5);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function formatPhotonAddress(props: any): string {
  const streetParts = [props.street, props.housenumber].filter(Boolean).join(", ");
  const neighborhood = props.district || props.suburb || "";
  const cityState = [props.city || props.town || props.village, props.state]
    .filter(Boolean)
    .join(" - ");

  const segments = [streetParts, neighborhood, cityState].filter(Boolean);
  if (segments.length > 0) return segments.join(" • ");
  return [props.name, props.country].filter(Boolean).join(", ");
}

function formatNominatimAddress(item: any): { nome: string; endereco: string } {
  const addr = item.address ?? {};
  const nome =
    item.name ||
    addr.amenity ||
    addr.building ||
    addr.leisure ||
    addr.road ||
    String(item.display_name || "").split(",")[0];

  const street = [addr.road, addr.house_number].filter(Boolean).join(", ");
  const bairro = addr.suburb || addr.neighbourhood || addr.quarter || "";
  const cidade =
    addr.city || addr.town || addr.village || addr.municipality || "";
  const uf = addr.state || "";

  const parts = [street, bairro, [cidade, uf].filter(Boolean).join(" - ")].filter(
    Boolean
  );
  const endereco = parts.length > 0 ? parts.join(" • ") : item.display_name;

  return { nome: String(nome).trim(), endereco: String(endereco).trim() };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function searchGooglePlaces(
  query: string,
  apiKey: string,
  userLat?: number,
  userLng?: number
): Promise<PlaceSearchResult[] | null> {
  try {
    const payload: Record<string, unknown> = {
      textQuery: query,
      languageCode: "pt-BR",
      regionCode: "BR",
      maxResultCount: 5,
    };

    if (
      typeof userLat === "number" &&
      typeof userLng === "number" &&
      Number.isFinite(userLat) &&
      Number.isFinite(userLng)
    ) {
      payload.locationBias = {
        circle: {
          center: { latitude: userLat, longitude: userLng },
          radius: 25000.0,
        },
      };
    }

    const res = await fetch(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "places.displayName,places.formattedAddress,places.location",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const places = Array.isArray(data?.places) ? data.places : [];
    if (places.length === 0) return null;

    /* eslint-disable @typescript-eslint/no-explicit-any */
    return places
      .filter(
        (p: any) =>
          p?.location &&
          typeof p.location.latitude === "number" &&
          typeof p.location.longitude === "number"
      )
      .map((p: any) => ({
        nome: p.displayName?.text || p.formattedAddress || query,
        endereco: p.formattedAddress || "",
        latitude: p.location.latitude,
        longitude: p.location.longitude,
        fonte: "google" as const,
      }));
    /* eslint-enable @typescript-eslint/no-explicit-any */
  } catch {
    return null;
  }
}

async function searchPhotonBrasil(
  query: string,
  userLat?: number,
  userLng?: number
): Promise<PlaceSearchResult[]> {
  try {
    const hasCoords =
      typeof userLat === "number" &&
      typeof userLng === "number" &&
      Number.isFinite(userLat) &&
      Number.isFinite(userLng);

    const coordsParam = hasCoords ? `&lat=${userLat}&lon=${userLng}` : "";
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      query
    )}&limit=10&lang=default${coordsParam}`;

    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const features = Array.isArray(data?.features) ? data.features : [];

    /* eslint-disable @typescript-eslint/no-explicit-any */
    const brOnly = features.filter((f: any) => {
      const code = String(f?.properties?.countrycode || "").toUpperCase();
      const country = String(f?.properties?.country || "").toLowerCase();
      return code === "BR" || country === "brazil" || country === "brasil";
    });

    return brOnly
      .filter(
        (f: any) =>
          Array.isArray(f?.geometry?.coordinates) &&
          f.geometry.coordinates.length >= 2
      )
      .map((f: any) => {
        const [lng, lat] = f.geometry.coordinates;
        const props = f.properties ?? {};
        const nome =
          props.name ||
          [props.street, props.housenumber].filter(Boolean).join(", ") ||
          query;
        return {
          nome: String(nome),
          endereco: formatPhotonAddress(props),
          latitude: Number(lat),
          longitude: Number(lng),
          fonte: "osm" as const,
        };
      });
    /* eslint-enable @typescript-eslint/no-explicit-any */
  } catch {
    return [];
  }
}

async function searchNominatimBrasil(
  query: string
): Promise<PlaceSearchResult[]> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      query
    )}&format=jsonv2&addressdetails=1&countrycodes=br&limit=8`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "Accept-Language": "pt-BR,pt;q=0.9",
        "User-Agent": "RotaFitApp/1.0 (gestao-personal-trainer)",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    /* eslint-disable @typescript-eslint/no-explicit-any */
    return data
      .filter((item: any) => item?.lat && item?.lon)
      .map((item: any) => {
        const { nome, endereco } = formatNominatimAddress(item);
        return {
          nome,
          endereco,
          latitude: Number(item.lat),
          longitude: Number(item.lon),
          fonte: "osm" as const,
        };
      });
    /* eslint-enable @typescript-eslint/no-explicit-any */
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SearchRequestBody;
    const query = body.query?.trim() || "";
    const apiKey = body.apiKey?.trim() || "";
    const userLat =
      typeof body.userLat === "number" && Number.isFinite(body.userLat)
        ? body.userLat
        : undefined;
    const userLng =
      typeof body.userLng === "number" && Number.isFinite(body.userLng)
        ? body.userLng
        : undefined;

    if (query.length < 3) {
      return NextResponse.json({ results: [] });
    }

    // Modo 1: Google Places API (New) com locationBias
    if (apiKey) {
      const googleResults = await searchGooglePlaces(
        query,
        apiKey,
        userLat,
        userLng
      );
      if (googleResults && googleResults.length > 0) {
        return NextResponse.json({
          results: sortAndFilterByDistance(googleResults, userLat, userLng),
        });
      }
    }

    // Modo 2: Busca Gratuita (Photon com lat/lon + fallback Nominatim Brasil)
    const photonResults = await searchPhotonBrasil(query, userLat, userLng);
    if (photonResults.length > 0) {
      return NextResponse.json({
        results: sortAndFilterByDistance(photonResults, userLat, userLng),
      });
    }

    const nominatimResults = await searchNominatimBrasil(query);
    return NextResponse.json({
      results: sortAndFilterByDistance(nominatimResults, userLat, userLng),
    });
  } catch {
    return NextResponse.json({ results: [] }, { status: 200 });
  }
}
