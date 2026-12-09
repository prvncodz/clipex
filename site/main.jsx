import { createRoot } from 'react-dom/client'
import { Check, Clapperboard, Copy, Film, Gamepad2, Github, Mic, Terminal } from 'lucide-react'
import { ClipDemo } from './ClipDemo'
import { Samples } from './Samples'
import { useCopy } from './useCopy'
import mark from './mark.svg'
import './styles.css'

const installCommand = 'npx skills add prvncodz/clipex'
const assetRoot = import.meta.env.BASE_URL

const steps = [
  { icon: Terminal, title: 'Install the skill', description: 'Copy the install command and run it in your terminal to add ClipEx to Codex or Claude Code.' },
  { icon: Film, title: 'Give it a video', description: 'Share the path to a local video. Give ClipEx timecodes or let it find the highlights.' },
  { icon: Clapperboard, title: 'Get your clips', description: 'ClipEx reframes the highlights, checks captions against the audio, and exports vertical MP4s.' },
]

const modes = [
  { name: 'Gameplay', icon: Gamepad2, image: 'gameplay.webp', description: 'Clip the action from a recording. Keep the gameplay centered or stack your facecam above it.' },
  { name: 'Podcast', icon: Mic, image: 'podcast-2.webp', description: 'Pull out moments that stand on their own. Keep the speaker in a wide crop with a title and timed captions.' },
]

function Brand() {
  return <a className="brand" href="#top"><img src={mark} alt="" width="36" height="36" />ClipEx</a>
}

const exports = [
  { name: 'YouTube Shorts', option: 'youtube', default: true, video: 'H.264 High 4.2 · 12 Mbps', audio: 'AAC · 192 kbps' },
  { name: 'Instagram Reels', option: 'instagram', default: true, video: 'H.264 High 4.2 · 4.5 Mbps, up to 5 Mbps', audio: 'AAC · 128 kbps' },
  { name: 'TikTok', option: 'tiktok', video: 'H.264 · CRF 18, slow CPU preset', audio: 'AAC · 128 kbps' },
  { name: 'X (Twitter)', option: 'x', alias: 'twitter', video: '720 × 1280 at 30 fps · H.264 High 4.1', audio: 'AAC stereo · 128 kbps' },
]

function ExportConfigurations() {
  return (
    <section className="exports" id="exports" aria-labelledby="exports-title">
      <div className="container">
        <h2 id="exports-title">Available export configurations</h2>
        <div className="export-grid">
          {exports.map(({ name, option, alias, default: isDefault, video, audio }) => (
            <article key={name}>
              <h3>{name}{isDefault && <span>Default</span>}</h3>
              <p>{video}</p>
              <p>{audio}</p>
              <code>--platform {option}</code>{alias && <> or <code>--platform {alias}</code></>}
            </article>
          ))}
        </div>
        <p className="export-note"><code>--platform all</code> exports YouTube Shorts, Instagram Reels, and TikTok. To include X, use <code>--platform youtube,tiktok,instagram,x</code>.</p>
      </div>
    </section>
  )
}

function InstallCommand() {
  const { copy, status } = useCopy(installCommand)
  const copied = status === 'copied'

  return (
    <div className="install" id="install">
      <div className="install-command">
        <code>{installCommand}</code>
        <button className="skill-button" type="button" onClick={copy} aria-label={copied ? 'Command copied' : 'Copy install command'}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className={status === 'error' ? 'install-error' : 'sr-only'} role="status">
        {copied ? 'Command copied.' : status === 'error' ? 'Select the command to copy it manually.' : ''}
      </p>
    </div>
  )
}

function App() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header" id="top">
        <div className="container header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#samples">Samples</a>
            <a href="#how-it-works">How it works</a>
            <a href="#modes">Modes</a>
            <a href="#exports">Exports</a>
          </nav>
          <a className="github-link" href="https://github.com/prvncodz/clipex">
            <Github size={17} aria-hidden="true" />
            Star on GitHub
          </a>
        </div>
      </header>

      <main id="main">
        <section className="hero container" data-enter aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span></span> Free video clipping skill</p>
            <h1 id="hero-title">Long videos.<br /><em>Short clips.</em></h1>
            <p className="hero-description">Turn gameplay and podcasts into captioned vertical clips with the ClipEx skill for Codex and Claude Code.</p>
            <InstallCommand />
          </div>
          <ClipDemo />
        </section>

        <Samples />

        <section className="workflow" id="how-it-works" aria-labelledby="workflow-title">
          <div className="container">
            <h2 id="workflow-title">How it works</h2>
            <ol className="steps">
              {steps.map(({ icon: Icon, title, description }) => (
                <li key={title}>
                  <span className="step-icon"><Icon size={21} strokeWidth={1.75} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="modes container" id="modes" aria-labelledby="modes-title">
          <h2 id="modes-title">Two ways to clip</h2>
          <div className="modes-grid">
            {modes.map(({ name, icon: Icon, image, description }) => (
              <article className="mode" key={name}>
                <img className="mode-image" src={assetRoot + image} alt="" width="600" height="350" loading="lazy" />
                <div className="mode-copy">
                  <span className="mode-icon"><Icon size={19} aria-hidden="true" /></span>
                  <div><h3>{name}</h3><p>{description}</p></div>
                </div>
              </article>
            ))}
          </div>
        </section>
        <ExportConfigurations />
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div><Brand /><p>Free to use under the MIT license.</p></div>
        </div>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
