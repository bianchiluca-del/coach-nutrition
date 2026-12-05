// Sort la liste des phrases de la visite (JSON) pour l'enregistrement.
import { tourAudioScript } from '../../src/lib/tourSteps.js';
process.stdout.write(JSON.stringify(tourAudioScript(), null, 2));
