import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Window } from './stageshow/window'
import './samples.css'

const videos = import.meta.glob('../samples/*.mp4', { eager: true, query: '?url', import: 'default' })
const posters = import.meta.glob('./sample-posters/*.webp', { eager: true, query: '?url', import: 'default' })

const samples = [
  { file: 'foltyn-gta', title: 'Foltyn GTA', category: 'Gameplay' },
  { file: 'raj-shamani-sam-altman', title: 'Raj Shamani and Sam Altman', category: 'Podcast' },
  { file: 'ishowspeed-gta', title: 'IShowSpeed GTA', category: 'Gameplay' },
  { file: 'jensen-huang', title: 'Jensen Huang', category: 'Podcast' },
  { file: 'theo-von-sam-altman', title: 'Theo Von and Sam Altman', category: 'Podcast' },
].map(sample => ({
  ...sample,
  video: videos[`../samples/${sample.file}.mp4`],
  poster: posters[`./sample-posters/${sample.file}.webp`],
}))

export function Samples() {
  const [selected, setSelected] = useState(samples[0])
  return (
    <section className="samples" id="samples" aria-labelledby="samples-title">
      <div className="container">
        <div className="samples-heading">
          <h2 id="samples-title">Samples</h2>
          <p>Gameplay and podcast clips made with ClipEx.</p>
        </div>

        <Window className="sample-window" title="ClipEx Preview" lights="grey">
          <div className="sample-gallery">
            <div className="sample-screen">
              <video
                id="sample-player"
                key={selected.file}
                aria-label={selected.title}
                src={selected.video}
                poster={selected.poster}
                controls
                playsInline
                preload="none"
              />
            </div>
            <div className="sample-queue">
              {samples.map(sample => {
                const active = sample === selected
                const Icon = active ? Check : ChevronRight
                return (
                  <button
                    type="button"
                    className="sample-option"
                    key={sample.file}
                    aria-pressed={active}
                    aria-controls="sample-player"
                    onClick={() => setSelected(sample)}
                  >
                    <img src={sample.poster} alt="" width="40" height="54" loading="lazy" />
                    <span className="sample-label">
                      <strong>{sample.title}</strong>
                      {sample.category && <span>{sample.category}</span>}
                    </span>
                    <Icon size={17} aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </div>
        </Window>
      </div>
    </section>
  )
}
