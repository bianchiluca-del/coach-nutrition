export async function stopScannerControls(controls) {
  try {
    await controls?.stop();
  } catch {
    // ZXing peut tenter d'éteindre la torche après l'arrêt de la piste vidéo.
  }
}
