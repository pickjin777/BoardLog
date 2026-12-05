import { translate } from '../i18n/translate';

export interface CompressionResult {
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
}

/**
 * Compresses an image file using HTML Canvas:
 * - Max dimension: 1600px
 * - Format: JPEG (quality 0.7)
 * - Supported formats: jpg, jpeg, png, webp
 * - Max output size: 2MB check
 */
export async function compressImage(file: File, rotationDeg: number = 0): Promise<CompressionResult> {
  // Validate MIME type
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
  if (!allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error(translate('image.type'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(translate('image.read')));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(translate('image.parse')));
      img.onload = () => {
        try {
          const maxDim = 1600;
          let { width, height } = img;

          // Scale down if larger than maxDim
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return reject(new Error(translate('image.canvas')));
          }

          // Handle rotation
          const isRotatedQuarter = rotationDeg === 90 || rotationDeg === 270;
          canvas.width = isRotatedQuarter ? height : width;
          canvas.height = isRotatedQuarter ? width : height;

          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((rotationDeg * Math.PI) / 180);
          ctx.drawImage(img, -width / 2, -height / 2, width, height);
          ctx.restore();

          const quality = 0.7;
          const dataUrl = canvas.toDataURL('image/jpeg', quality);

          // Calculate approximate byte size of base64
          const head = 'data:image/jpeg;base64,';
          const sizeBytes = Math.round(((dataUrl.length - head.length) * 3) / 4);

          // 2MB check
          const MAX_SIZE = 2 * 1024 * 1024;
          if (sizeBytes > MAX_SIZE) {
            return reject(new Error(translate('image.tooBig', { size: Math.round(sizeBytes / 1024) })));
          }

          resolve({
            dataUrl,
            sizeBytes,
            width: canvas.width,
            height: canvas.height
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error(translate('image.process')));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Re-rotates an existing dataUrl
 */
export async function rotateDataUrl(dataUrl: string, rotationDegDelta: number = 90): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error(translate('image.rotate')));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error(translate('image.canvasShort')));

      canvas.width = img.height;
      canvas.height = img.width;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotationDegDelta * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);

      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    img.src = dataUrl;
  });
}
