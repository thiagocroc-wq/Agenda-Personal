/**
 * Comprime e redimensiona uma imagem enviada (câmera ou galeria) via <canvas>
 * para um avatar quadrado de no máximo 256x256px em JPEG (qualidade 0.8, ~20 KB).
 */
export function comprimirImagemAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Selecione um arquivo de imagem válido."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("Não foi possível ler o arquivo de imagem."));

    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error("Não foi possível processar a imagem selecionada."));

      img.onload = () => {
        const MAX_SIZE = 256;
        const minSide = Math.min(img.width, img.height);
        const targetSize = Math.min(MAX_SIZE, minSide);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        const canvas = document.createElement("canvas");
        canvas.width = targetSize;
        canvas.height = targetSize;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Erro ao inicializar o processador de imagem."));
          return;
        }

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.drawImage(
          img,
          sx,
          sy,
          minSide,
          minSide,
          0,
          0,
          targetSize,
          targetSize
        );

        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        resolve(dataUrl);
      };

      img.src = String(reader.result);
    };

    reader.readAsDataURL(file);
  });
}
