// The cut, made in Video Editor (https://github.com/matteodante/video-editor) from its command line, in a library of its own:
//   node assemble.mjs [export]      VIDEO_EDITOR is the installed app's folder on Windows
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
const here = import.meta.dirname,
  APP =
    process.env.VIDEO_EDITOR ??
    path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Video Editor')
const lib = path.join(here, 'out/library'),
  clip = (n) => path.join(here, `out/clips/${n}.mp4`),
  dir = process.env.OUT ?? 'out/cut',
  film = process.env.FILM ?? 'out/film.mp4',
  sound = path.join(here, dir, 'mix.wav')
const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', EDITOR_WORKSPACE: lib }
const ve = (...a) => {
  const s = execFileSync(
    path.join(APP, 'Video Editor.exe'),
    [path.join(APP, 'resources/app/mcp/launcher.mjs'), ...a],
    {
      env,
      encoding: 'utf8',
      maxBuffer: 1e9,
      stdio: ['ignore', 'pipe', 'inherit'],
    }
  )
  return s.trim().startsWith('{') ? JSON.parse(s) : s
}
// [film frame, clip, first frame of the clip, frames]: the shots that cut.py drew, one clip each
const shots = JSON.parse(
    fs.readFileSync(path.join(here, dir, 'cut.json'), 'utf8')
  ),
  total = shots.at(-1)[0] + shots.at(-1)[1]
export const cut = shots.map(([at, n], i) => [
  at,
  `../../${dir}/${String(i + 1).padStart(2, '0')}`,
  0,
  n,
])
const size = process.env.SHAPE === '4:5' ? [1080, 1350] : [1920, 1080]
const names = [...new Set(cut.map((c) => c[1]))]
fs.mkdirSync(lib, { recursive: true })
if (!fs.existsSync(path.join(lib, '.freecut-workspace.json')))
  fs.writeFileSync(
    path.join(lib, '.freecut-workspace.json'),
    JSON.stringify({ schemaVersion: '2.0', createdAt: Date.now() })
  )
const made = ve(
  'create-project',
  `Portfolio ${path.basename(dir)} ${new Date().toISOString().slice(11, 19).replaceAll(':', '-')}`,
  ...names.map(clip),
  sound,
  '--width',
  String(size[0]),
  '--height',
  String(size[1]),
  '--fps',
  '60'
)
const id = (f) =>
  made.media.find(
    (m) =>
      path.basename(m.path ?? m.filePath ?? m.name ?? m.fileName) ===
      path.basename(f)
  )
const commands = [
  ...cut.map(([at, name, from, n], i) => ({
    op: 'overwriteEdit',
    source: {
      mediaId: id(clip(name)).mediaId,
      kind: 'video',
      sourceIn: from,
      sourceOut: from + n,
      sourceFps: 60,
      sourceSize: size,
      hasAudio: false,
    },
    record_in: at,
    video_track_id: 'track-1',
    video_item_id: `shot-${i + 1}`,
  })),
  {
    op: 'overwriteEdit',
    source: {
      mediaId: id(sound).mediaId,
      kind: 'audio',
      sourceIn: 0,
      sourceOut: total,
      sourceFps: 60,
    },
    record_in: 0,
    audio_track_id: 'track-2',
    audio_item_id: 'mix',
  },
]
fs.writeFileSync(
  path.join(here, dir, 'edit.json'),
  JSON.stringify(commands, null, 1)
)
console.log(
  ve(
    'run',
    made.projectPath,
    '--commands',
    `@${path.join(here, dir, 'edit.json')}`,
    '--summary'
  )
)
fs.writeFileSync(path.join(here, dir, 'project-path.txt'), made.projectPath)
if (process.argv[2] === 'export') {
  fs.rmSync(path.join(here, film), { force: true })
  console.log(
    ve('export', made.projectPath, path.join(here, film), '--codec', 'h264')
  )
}
