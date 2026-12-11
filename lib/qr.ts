import QRCode from 'qrcode';

/** The live site's address. A printed code must open it, wherever the code was made (localhost included). */
export const LIVE = 'https://www.getloopdin.social';

/** A QR code for the text as an SVG: dark ink on white, with the four-module quiet zone scanners need. */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 4, color: { dark: '#14141a', light: '#ffffff' } });
}
