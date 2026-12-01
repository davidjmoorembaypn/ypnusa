# Homepage hero media

- `hero-video-v1-1080.mp4`, `hero-video-v1-720.mp4`: the site's existing aerial neighborhood
  footage, re-encoded from the WordPress media library originals. The owner asked to keep it.
  Where that footage first came from, and its license, is not recorded in this repo.
- `hero-video-v1-phone-360.mp4` (Dec 2026): 11-second 360x640 portrait crop of the 1080p file
  for phones, made with ffmpeg (H.264 main, CRF 28, 24 fps, no audio, faststart). Its last second
  cross-fades into its first so the loop has no jump:

  ```
  ffmpeg -i hero-video-v1-1080.mp4 -filter_complex "[0:v]crop=ih*9/16:ih,scale=360:640:flags=lanczos,fps=24,format=yuv420p,split=2[a][b];[a]trim=1:12,setpts=PTS-STARTPTS[x];[b]trim=0:1,setpts=PTS-STARTPTS[y];[x][y]xfade=transition=fade:duration=1:offset=10[v]" -map "[v]" -an -c:v libx264 -profile:v main -level 3.1 -preset veryslow -crf 28 -pix_fmt yuv420p -movflags +faststart hero-video-v1-phone-360.mp4
  ```
- `hero-poster-v1-*.webp`: stills of the first frame of the same footage.

The phone file is a crop of the same footage, so it carries the same source and license.
