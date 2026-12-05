"""Enregistre la voix de Pépine (réglage « F1 » choisi par Luca, déc. 2026).

Usage (depuis la racine du projet) :
    npm run voix:pepine
Prérequis : pip install piper-tts ; ffmpeg ; le modèle fr_FR-siwis-medium
(https://huggingface.co/rhasspy/piper-voices, fr/fr_FR/siwis/medium) dans
scripts/voix/modele/ (non versionné). Voix libre (jeu de données SIWIS, CC BY 4.0).
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.environ.get('PEPINE_MODEL', os.path.join(HERE, 'modele', 'fr_FR-siwis-medium.onnx'))
OUT = os.path.join(HERE, '..', '..', 'public', 'audio', 'pepine')

# Réglage F1 : intonation vivante, vitesse normale, voix un peu plus haute et adoucie.
PIPER = ['--length-scale', '0.98', '--noise-scale', '0.75', '--noise-w-scale', '0.85', '--sentence-silence', '0.22']
SR, PITCH = 22050, 1.17
FILTER = (f'asetrate={int(SR * PITCH)},aresample={SR},atempo={round(1 / PITCH * 1.02, 4)},'
          'highpass=f=140,equalizer=f=3500:t=q:w=1.2:g=-4,equalizer=f=6500:t=q:w=1:g=-4,'
          'lowpass=f=10500,loudnorm=I=-18:TP=-2')

def main():
    entries = json.load(sys.stdin)
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for entry in entries:
            wav = os.path.join(tmp, entry['audio'] + '.wav')
            mp3 = os.path.join(OUT, entry['audio'] + '.mp3')
            subprocess.run([sys.executable, '-m', 'piper', '-m', MODEL, '-f', wav, *PIPER],
                           input=entry['text'].encode('utf-8'), check=True, capture_output=True)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', FILTER,
                            '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '64k', mp3], check=True)
            print('✓', entry['audio'])

if __name__ == '__main__':
    main()
