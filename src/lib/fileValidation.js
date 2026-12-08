const MAX_PDF_MB = 10;
const MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024;

export function validarArchivoPDF(file, maxMB = MAX_PDF_MB) {
  if (!file) return 'No se seleccionó ningún archivo.';

  const esPDF =
    file.type === 'application/pdf' ||
    file.name?.toLowerCase().endsWith('.pdf');

  if (!esPDF) {
    return 'Solo se permiten archivos en formato PDF (.pdf).';
  }

  const limiteBytes = maxMB === MAX_PDF_MB ? MAX_PDF_BYTES : maxMB * 1024 * 1024;
  if (file.size > limiteBytes) {
    const tamanoMB = (file.size / (1024 * 1024)).toFixed(1);
    return `El archivo pesa ${tamanoMB} MB y supera el límite permitido de ${maxMB} MB.`;
  }

  return null;
}
