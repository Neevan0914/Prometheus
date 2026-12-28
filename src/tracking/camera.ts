export interface TrackingError {
  title: string
  help: string
}

export async function openCamera(): Promise<MediaStream> {
  // Browsers hide mediaDevices on pages that are not served over HTTPS or localhost.
  if (!navigator.mediaDevices) throw new DOMException('Insecure page', 'SecurityError')

  return navigator.mediaDevices.getUserMedia({
    audio: false,
    // The hand model shrinks each frame anyway, so a small video tracks as well and costs less.
    video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30 } },
  })
}

export function describeCameraError(error: unknown): TrackingError {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
      return {
        title: 'Camera access is blocked',
        help: 'Allow the camera from the icon in the address bar, then try again. If it is already allowed, check the camera privacy settings on your computer.',
      }
    case 'NotFoundError':
      return {
        title: 'No camera found',
        help: 'Connect a webcam, then try again.',
      }
    case 'NotReadableError':
    case 'AbortError':
      return {
        title: 'The camera is busy',
        help: 'Close other apps that use the camera, such as a video call, then try again.',
      }
    case 'SecurityError':
      return {
        title: 'The camera needs a secure page',
        help: 'Open Prometheus from localhost or an https address.',
      }
    default:
      return {
        title: 'The camera did not start',
        help: 'Reconnect the camera or restart the browser, then try again.',
      }
  }
}
