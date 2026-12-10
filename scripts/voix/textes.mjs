// Sort la liste des phrases de Pépine (JSON) pour l'enregistrement :
// visites guidées + annonces de nouveautés.
import { tourAudioScript, spokenText } from '../../src/lib/tourSteps.js';
import { ANNOUNCEMENTS } from '../../src/lib/announcements.js';

const news = ANNOUNCEMENTS.filter(item => item.audio).map(item => ({ audio: item.audio, text: spokenText({ speech: item.body }) }));
process.stdout.write(JSON.stringify([...tourAudioScript(), ...news], null, 2));
