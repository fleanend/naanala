"""Generate browser-compatible MP3s from the exercise recordings at build time."""

from subprocess import run

from imageio_ffmpeg import get_ffmpeg_exe

from .dataset import BROWSER_AUDIO_ROOT, load_dataset


def main() -> None:
    ffmpeg = get_ffmpeg_exe()
    recordings = load_dataset().audio_files
    BROWSER_AUDIO_ROOT.mkdir(exist_ok=True)
    for audio_id, source in recordings.items():
        target = BROWSER_AUDIO_ROOT / (audio_id + ".mp3")
        if target.is_file() and target.stat().st_mtime_ns >= source.stat().st_mtime_ns:
            continue
        temporary = target.with_suffix(".tmp.mp3")
        run([
            ffmpeg, "-nostdin", "-v", "error", "-y", "-i", str(source),
            "-map", "0:a:0", "-c:a", "libmp3lame", "-q:a", "3", str(temporary),
        ], check=True)
        temporary.replace(target)
    print(f"MP3 recordings available: {len(recordings)}")


if __name__ == "__main__":
    main()
