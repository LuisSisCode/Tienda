/**
 * Utility para compresión y optimización de imágenes en el cliente (navegador).
 * Convierte cualquier imagen (JPG, PNG, HEIC, 4K) a formato WebP ligero (max 1200px, calidad 0.8)
 * utilizando HTML5 Canvas API sin dependencias externas pesadas.
 * 
 * @param {File} file - Archivo de imagen original a comprimir
 * @param {Object} options
 * @param {number} [options.maxWidthOrHeight=1200] - Dimensión máxima (ancho o alto)
 * @param {number} [options.quality=0.8] - Calidad de compresión WebP (0.1 a 1.0)
 * @param {string} [options.fileType='image/webp'] - Formato objetivo ('image/webp' o 'image/jpeg')
 * @returns {Promise<File>} Archivo comprimido en formato WebP (o el archivo original en caso de incompatibilidad de formato)
 */
export async function compressImage(file, options = {}) {
  const {
    maxWidthOrHeight = 1200,
    quality = 0.8,
    fileType = 'image/webp'
  } = options;

  if (!file || (!file.type.startsWith('image/') && !file.name.match(/\.(heic|heif|jpg|jpeg|png|webp)$/i))) {
    return file;
  }

  // Si ya es webp y pesa menos de 300KB, retornar directamente
  if (file.type === 'image/webp' && file.size < 300 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    let objectUrl = null;
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      return resolve(file);
    }

    const img = new Image();
    img.src = objectUrl;

    const cleanup = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onload = () => {
      let width = img.width;
      let height = img.height;

      if (!width || !height) {
        cleanup();
        return resolve(file);
      }

      // Calcular dimensiones manteniendo la relación de aspecto
      if (width > maxWidthOrHeight || height > maxWidthOrHeight) {
        if (width > height) {
          height = Math.round((height * maxWidthOrHeight) / width);
          width = maxWidthOrHeight;
        } else {
          width = Math.round((width * maxWidthOrHeight) / height);
          height = maxWidthOrHeight;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        cleanup();
        return resolve(file);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          cleanup();
          if (!blob) {
            resolve(file); // Fallback al archivo original en caso de fallo inesperado
            return;
          }

          const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
          const extension = fileType === 'image/webp' ? '.webp' : '.jpg';
          const newFileName = `${baseName}_opt${extension}`;

          const compressedFile = new File([blob], newFileName, {
            type: fileType,
            lastModified: Date.now(),
          });

          console.log(`[Image Compress] Original (${file.name}): ${(file.size / 1024).toFixed(1)} KB -> Comprimido: ${(compressedFile.size / 1024).toFixed(1)} KB (${width}x${height}px)`);
          resolve(compressedFile);
        },
        fileType,
        quality
      );
    };

    img.onerror = () => {
      cleanup();
      // En caso de que el navegador no soporte decodificar HEIC nativamente en Canvas (ej. Chrome desktop con HEIC),
      // se devuelve el archivo original de forma transparente para que el backend lo procese.
      console.warn(`[Image Compress] El navegador no pudo decodificar ${file.name}. Usando archivo original como fallback.`);
      resolve(file);
    };
  });
}

/**
 * Formatea el tamaño de un archivo en formato legible (KB / MB)
 */
export function formatFileSize(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
