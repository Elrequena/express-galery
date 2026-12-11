import { AnimationEngine } from '../engine/AnimationEngine.ts'
import { densityConfig, sizeConfig } from '../media/config.ts'
import { BackgroundImage } from './BackgroundImage.ts'
import { BackgroundAudio } from '../media/BackgroundAudio.ts'
import { FolderList } from '../media/FolderList.ts'
import { MediaLibrary } from '../media/MediaLibrary.ts'

const DEFAULT_BG = '#0b0b0e'
const icon = (path: string) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">${path}</svg>`
const FULLSCREEN_ICON = icon('<path d="M5 5h5v2H7v3H5zM14 5h5v5h-2V7h-3zM5 14h2v3h3v2H5zM17 14h2v5h-5v-2h3z"/>')
const EXIT_FULLSCREEN_ICON = icon('<path d="M8 5h2v5H5V8h3zM14 5h2v3h3v2h-5zM5 14h5v5H8v-3H5zM14 14h5v2h-3v3h-2z"/>')

type State = 'idle' | 'playing' | 'paused'

export class AppUI {
  private source = new MediaLibrary()
  private folders = new FolderList()
  private audio = new BackgroundAudio()
  private bg = new BackgroundImage()
  private bgInput = el('input', { type: 'file', accept: 'image/*,.jpg,.jpeg,.png,.webp,.gif', hidden: '' }) as HTMLInputElement
  private bgSelect = el('select', { 'aria-label': 'Imagen de fondo de las carpetas' }) as HTMLSelectElement
  private bgName = el('span', { class: 'fname' }, 'Sin imagen')
  private bgClear = el('button', { class: 'btn', type: 'button' }, 'Quitar') as HTMLButtonElement
  private bgNote = el('p', { class: 'note' })
  private bgFitHeight = el('button', { class: 'btn on', type: 'button' }, 'Alto') as HTMLButtonElement
  private bgFitWidth = el('button', { class: 'btn', type: 'button' }, 'Ancho') as HTMLButtonElement
  private imageFiles: File[] = []
  private audioInput = el('input', { type: 'file', accept: 'audio/*,video/mp4,video/webm,video/quicktime,.mp3,.m4a,.ogg,.wav,.flac,.mp4,.webm,.mov', hidden: '' }) as HTMLInputElement
  private videoSelect = el('select', { 'aria-label': 'Audio de un video de las carpetas' }) as HTMLSelectElement
  private audioName = el('span', { class: 'fname' }, 'Sin audio')
  private audioClear = el('button', { class: 'btn', type: 'button' }, 'Quitar') as HTMLButtonElement
  private audioNote = el('p', { class: 'note' })
  private videoFiles: File[] = []
  private folderList = el('ul', { class: 'folders' })
  private folderNote = el('p', { class: 'note' })
  private engine: AnimationEngine
  private state: State = 'idle'
  private started = false

  private input = el('input', { type: 'file', hidden: '' }) as HTMLInputElement
  private pick = el('button', { class: 'btn' }, 'Añadir carpeta') as HTMLButtonElement
  private info = el('span', { class: 'info' })
  private slider = el('input', { type: 'range', min: '2', max: '30', step: '1', value: '10' }) as HTMLInputElement
  private secs = el('span', { class: 'secs' }, '10 s')
  private sizeSlider = el('input', { type: 'range', min: '1', max: String(sizeConfig.scales.length), step: '1', value: String(sizeConfig.default + 1), 'aria-label': 'Tamaño' }) as HTMLInputElement
  private count = el('input', { type: 'number', min: String(densityConfig.min), max: String(densityConfig.max), step: '1', value: String(densityConfig.default) }) as HTMLInputElement
  private play = el('button', { class: 'btn primary' }, 'Iniciar') as HTMLButtonElement
  private stop = el('button', { class: 'btn' }, 'Detener') as HTMLButtonElement
  private empty = el('div', { class: 'empty' })
  private dock!: HTMLElement
  private loadingLabel = el('span', {})
  private loading = el('div', { class: 'loading', role: 'status', hidden: '' }, el('span', { class: 'spinner' }), this.loadingLabel)
  private confirmDialog = el('div', { class: 'modal', hidden: '' })
  private pending = 0
  private openPanel: () => void = () => {}

  constructor(root: HTMLElement) {
    this.input.setAttribute('webkitdirectory', '')
    const stage = el('div', { class: 'stage' })
    const bar = el('div', { class: 'bar' })
    const minus = el('button', { class: 'step', type: 'button', 'aria-label': 'Menos' }, '−')
    const plus = el('button', { class: 'step', type: 'button', 'aria-label': 'Más' }, '+')
    const dens = el('span', { class: 'stepper' }, minus, this.count, plus)
    const pin = el('input', { type: 'checkbox' }) as HTMLInputElement
    const fix = el('label', { class: 'switch' }, pin, el('span', { class: 'track' }), 'Fijar')
    const gear = el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Ajustes', title: 'Ajustes' }, '⚙︎')
    bar.append(this.pick, this.info, this.play, this.stop, fix)
    const fullscreen = this.createFullscreenToggle()
    if (fullscreen) bar.append(fullscreen)
    bar.append(gear)

    // Panel de ajustes (por ahora solo Apariencia); crecerá con más secciones.
    const color = el('input', { type: 'color', value: DEFAULT_BG }) as HTMLInputElement
    const reset = el('button', { class: 'btn', type: 'button' }, 'Restablecer')
    const pickBg = el('button', { class: 'btn', type: 'button' }, 'Elegir')
    const clearAll = el('button', { class: 'btn danger', type: 'button' }, 'Limpiar todo')
    const pickAudio = el('button', { class: 'btn', type: 'button' }, 'Elegir')
    const vol = el('input', { type: 'range', min: '0', max: '100', step: '1', value: '50', 'aria-label': 'Volumen' }) as HTMLInputElement
    const panel = el(
      'div',
      { class: 'panel', hidden: '' },
      el('h2', {}, 'Carpetas'),
      this.folderList,
      this.folderNote,
      el('h2', { class: 'spaced' }, 'Visualización'),
      el('div', { class: 'row' }, el('label', {}, 'Tiempo'), el('span', { class: 'row-ctrl' }, this.slider, this.secs)),
      el('div', { class: 'row' }, el('label', {}, 'Densidad'), dens),
      el('div', { class: 'row' }, el('label', {}, 'Tamaño'), this.sizeSlider),
      el('h2', { class: 'spaced' }, 'Sonido'),
      el('div', { class: 'row' }, this.audioName, this.audioClear),
      el('div', { class: 'row' }, el('label', {}, 'Desde carpetas'), this.videoSelect),
      el('div', { class: 'row' }, el('label', {}, 'Desde el equipo'), pickAudio),
      el('div', { class: 'row' }, el('label', {}, 'Volumen'), vol),
      this.audioNote,
      el('h2', { class: 'spaced' }, 'Apariencia'),
      el('div', { class: 'row' }, el('label', {}, 'Color de fondo'), el('span', { class: 'row-ctrl' }, color, reset)),
      el('div', { class: 'row' }, this.bgName, this.bgClear),
      el('div', { class: 'row' }, el('label', {}, 'Imagen de carpetas'), this.bgSelect),
      el('div', { class: 'row' }, el('label', {}, 'Imagen del equipo'), pickBg),
      el('div', { class: 'row' }, el('label', {}, 'Ajustar a'), el('span', { class: 'row-ctrl' }, this.bgFitHeight, this.bgFitWidth)),
      this.bgNote,
      el('h2', { class: 'spaced' }, 'Datos'),
      el('div', { class: 'row' }, el('label', {}, 'Imágenes, videos y audio'), clearAll),
    )
    clearAll.onclick = () => this.confirmDialog.hidden = false
    const applyBg = (c: string) => {
      document.body.style.backgroundColor = c
      document.body.classList.toggle('light-bg', isLight(c))
      color.value = c
    }
    color.oninput = () => applyBg(color.value)
    reset.onclick = () => applyBg(DEFAULT_BG)

    const dock = (this.dock = el('div', { class: 'dock' }, el('div', { class: 'dock-inner' }, panel, bar)))
    const setPanel = (open: boolean) => {
      panel.hidden = !open
      dock.classList.toggle('open', open)
    }
    this.openPanel = () => setPanel(true)
    gear.onclick = () => setPanel(!!panel.hidden)
    document.addEventListener('pointerdown', (e) => {
      const t = e.target as Node
      if (!panel.hidden && !panel.contains(t) && !gear.contains(t)) setPanel(false)
    })
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      if (!this.confirmDialog.hidden) this.confirmDialog.hidden = true
      else setPanel(false)
    })
    const cancel = el('button', { class: 'btn', type: 'button' }, 'Cancelar')
    const confirm = el('button', { class: 'btn danger-solid', type: 'button' }, 'Limpiar')
    this.confirmDialog.append(
      el(
        'div',
        { class: 'modal-box', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'clear-title' },
        el('h2', { id: 'clear-title' }, '¿Limpiar todo?'),
        el('p', {}, 'Se quitarán las carpetas, la imagen de fondo y el audio cargados, y se detendrá la animación. Esta acción no se puede deshacer.'),
        el('div', { class: 'modal-actions' }, cancel, confirm),
      ),
    )
    cancel.onclick = () => (this.confirmDialog.hidden = true)
    this.confirmDialog.addEventListener('pointerdown', (e) => {
      if (e.target === this.confirmDialog) this.confirmDialog.hidden = true
    })
    confirm.onclick = () => {
      this.confirmDialog.hidden = true
      this.clearEverything()
    }
    root.append(stage, this.empty, dock, this.loading, this.confirmDialog,this.input, this.audioInput, this.bgInput)

    const useAudio = async (file: File) => {
      this.audioNote.textContent = ''
      const ok = await this.withLoading(`Cargando ${file.name}…`, () => this.audio.setFile(file))
      if (!ok) this.audioNote.textContent = 'No se pudo reproducir ese audio.'
      this.render()
    }
    const useBg = async (file: File) => {
      this.bgNote.textContent = ''
      const ok = await this.withLoading(`Cargando ${file.name}…`, () => this.bg.setFile(file))
      if (!ok) this.bgNote.textContent = 'No se pudo cargar esa imagen.'
      this.renderBg()
    }
    pickBg.onclick = () => this.bgInput.click()
    this.bgInput.onchange = () => {
      const f = this.bgInput.files?.[0]
      this.bgInput.value = ''
      if (f) void useBg(f)
    }
    this.bgSelect.onchange = () => {
      const f = this.imageFiles[Number(this.bgSelect.value)]
      if (f) void useBg(f)
    }
    this.bgClear.onclick = () => {
      this.bg.clear()
      this.bgNote.textContent = ''
      this.renderBg()
    }
    const setFit = (fit: 'height' | 'width') => {
      this.bg.setFit(fit)
      this.bgFitHeight.classList.toggle('on', fit === 'height')
      this.bgFitWidth.classList.toggle('on', fit === 'width')
    }
    this.bgFitHeight.onclick = () => setFit('height')
    this.bgFitWidth.onclick = () => setFit('width')
    pickAudio.onclick = () => this.audioInput.click()
    this.audioInput.onchange = () => {
      const f = this.audioInput.files?.[0]
      this.audioInput.value = ''
      if (f) void useAudio(f)
    }
    this.videoSelect.onchange = () => {
      const f = this.videoFiles[Number(this.videoSelect.value)]
      if (f) void useAudio(f)
    }
    this.audioClear.onclick = () => {
      this.audio.clear()
      this.audioNote.textContent = ''
      this.render()
    }
    vol.oninput = () => this.audio.setVolume(Number(vol.value) / 100)

    pin.onchange = () => dock.classList.toggle('pinned', pin.checked)
    let hideTimer = 0
    const reveal = () => {
      dock.classList.add('shown')
      clearTimeout(hideTimer)
      hideTimer = window.setTimeout(() => {
        dock.classList.remove('shown')
        // A focused control (e.g. the number field) would otherwise keep the bar visible.
        if (document.activeElement instanceof HTMLElement && dock.contains(document.activeElement)) document.activeElement.blur()
      }, 3000)
    }
    // Space starts / pauses / resumes. Its default action is blocked so a focused button is not also activated.
    const isTyping = (e: Event) => e.target instanceof HTMLInputElement && e.target.type === 'number'
    window.addEventListener('keyup', (e) => {
      if (e.key === ' ' && !isTyping(e)) e.preventDefault()
    })
    window.addEventListener('keydown', (e) => {
      if (e.key === ' ' && !isTyping(e)) {
        e.preventDefault()
        if (!e.repeat && !this.play.disabled) this.onPlay()
      }
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Escape') return
      reveal()
    })
    // Touch has no hover: a tap anywhere shows the bar, and it hides again after a few seconds
    // (each tap on the bar itself restarts the countdown).
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') reveal()
    })
    this.engine = new AnimationEngine(stage, this.source)

    this.pick.onclick = () => this.input.click()
    this.input.onchange = () => void this.onFolder()
    this.slider.oninput = () => {
      this.engine.displayTime = Number(this.slider.value)
      this.secs.textContent = `${this.slider.value} s`
    }
    const setCount = (n: number) => {
      const v = Math.min(densityConfig.max, Math.max(densityConfig.min, Math.round(n) || densityConfig.default))
      this.count.value = String(v)
      this.engine.density = v
    }
    this.sizeSlider.oninput = () => {
      this.engine.sizeScale = sizeConfig.scales[Number(this.sizeSlider.value) - 1]
    }
    this.count.onchange = () => setCount(Number(this.count.value))
    minus.onclick = () => setCount(Number(this.count.value) - 1)
    plus.onclick = () => setCount(Number(this.count.value) + 1)
    this.play.onclick = () => this.onPlay()
    this.stop.onclick = () => {
      this.engine.stop()
      this.state = 'idle'
      this.render()
    }
    this.render()
  }

  private async onFolder() {
    const files = Array.from(this.input.files ?? [])
    this.input.value = '' // allows picking the same folder again later
    await this.withLoading('Leyendo carpeta…', async () => {
      const result = this.folders.add(files)
      if (result === 'duplicate') this.note('Esa carpeta ya está agregada.')
      else if (result === 'empty') this.note('La carpeta está vacía.')
      else this.note('')
      if (result !== 'added') this.openPanel()
      this.syncSource()
    })
  }

  /** Header-style button; null where the Fullscreen API is unavailable (e.g. iPhone Safari). */
  private createFullscreenToggle(): HTMLButtonElement | null {
    if (!document.documentElement.requestFullscreen) return null
    const button = el('button', { class: 'btn icon', type: 'button' }) as HTMLButtonElement
    const refresh = () => {
      const on = !!document.fullscreenElement
      const label = on ? 'Salir de pantalla completa' : 'Pantalla completa'
      button.innerHTML = on ? EXIT_FULLSCREEN_ICON : FULLSCREEN_ICON
      button.title = label
      button.setAttribute('aria-label', label)
    }
    button.onclick = () => {
      const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      request.catch(() => {})
    }
    document.addEventListener('fullscreenchange', refresh)
    refresh()
    return button
  }

  /** Shows the spinner while `task` runs. Paints once first so a synchronous task cannot block it. */
  private async withLoading<T>(label: string, task: () => T | Promise<T>): Promise<T> {
    this.pending++
    this.loadingLabel.textContent = label
    this.loading.hidden = false
    await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)))
    try {
      return await task()
    } finally {
      if (--this.pending === 0) this.loading.hidden = true
    }
  }

  /** Drops every loaded folder, the background image and the audio, and stops the animation. */
  private clearEverything() {
    this.engine.stop()
    this.state = 'idle'
    this.started = false
    this.folders.clear()
    this.audio.clear()
    this.bg.clear()
    this.audioNote.textContent = ''
    this.bgNote.textContent = ''
    this.note('')
    this.source.setFiles([])
    this.render()
  }

  private removeFolder(id: number) {
    this.folders.remove(id)
    this.note('')
    this.syncSource()
    if (!this.folders.folders.length) {
      this.engine.stop()
      this.state = 'idle'
    }
    this.render()
  }

  /** Feeds the combined files to the media library; playback keeps going. */
  private syncSource() {
    this.source.setFiles(this.folders.allFiles())
    this.render()
  }

  private note(text: string) {
    this.folderNote.textContent = text
    this.folderNote.style.display = text ? '' : 'none'
  }

  private onPlay() {
    if (this.state === 'idle') {
      this.engine.start()
      this.started = true
      this.state = 'playing'
    } else if (this.state === 'playing') {
      this.engine.pause()
      this.state = 'paused'
    } else {
      this.engine.resume()
      this.state = 'playing'
    }
    this.render()
  }

  private render() {
    const n = this.source.count
    this.dock.classList.toggle('always', !this.started)
    const i = this.source.images.count
    const v = this.source.videos.count
    const searched = this.folders.folders.length > 0
    const parts = []
    if (i) parts.push(`${i} ${i === 1 ? 'imagen' : 'imágenes'}`)
    if (v) parts.push(`${v} ${v === 1 ? 'video' : 'videos'}`)
    this.info.textContent = searched ? parts.join(' · ') || 'Sin archivos compatibles' : ''
    this.play.textContent = { idle: 'Iniciar', playing: 'Pausar', paused: 'Reanudar' }[this.state]
    this.play.disabled = n === 0
    this.stop.disabled = this.state === 'idle'

    let msg = ''
    if (!searched) msg = 'Elige una carpeta con imágenes (JPG, PNG, WEBP, GIF) o videos (MP4, WEBM, MOV) para empezar.'
    else if (n === 0) msg = 'No se encontraron imágenes ni videos compatibles en las carpetas agregadas.'
    else if (this.state === 'idle') msg = 'Pulsa «Iniciar» para crear la composición.'
    this.empty.replaceChildren(el('div', {}, el('h1', {}, 'Express Galery'), el('p', {}, msg)))
    this.empty.style.display = msg ? '' : 'none'
    this.renderFolders()
    this.renderAudio()
    this.renderBg()
    this.audio.sync(this.state)
  }

  private renderBg() {
    const f = this.bg.file
    this.bgName.textContent = f ? `Fondo: ${f.name}` : 'Sin imagen de fondo'
    this.bgName.title = f ? f.name : ''
    this.bgClear.style.visibility = f ? '' : 'hidden'
    this.imageFiles = this.folders.imageFiles()
    const opts = [el('option', { value: '' }, 'Elegir')]
    this.imageFiles.forEach((v, i) => opts.push(el('option', { value: String(i) }, v.name)))
    this.bgSelect.replaceChildren(...opts)
    const cur = f ? this.imageFiles.indexOf(f) : -1
    this.bgSelect.value = cur >= 0 ? String(cur) : ''
    this.bgSelect.disabled = this.imageFiles.length === 0
  }

  private renderAudio() {
    const f = this.audio.file
    this.audioName.textContent = f ? f.name : 'Sin audio'
    this.audioName.title = f ? f.name : ''
    this.audioClear.style.visibility = f ? '' : 'hidden'
    this.videoFiles = this.folders.videoFiles()
    const opts = [el('option', { value: '' }, 'Elegir')]
    this.videoFiles.forEach((v, i) => opts.push(el('option', { value: String(i) }, v.name)))
    this.videoSelect.replaceChildren(...opts)
    const cur = f ? this.videoFiles.indexOf(f) : -1
    this.videoSelect.value = cur >= 0 ? String(cur) : ''
    this.videoSelect.disabled = this.videoFiles.length === 0
  }

  private renderFolders() {
    const seen = new Map<string, number>()
    const rows = this.folders.folders.map((f) => {
      const n = (seen.get(f.name) ?? 0) + 1
      seen.set(f.name, n)
      const title = n > 1 ? `${f.name} (${n})` : f.name
      const parts = []
      if (f.images) parts.push(`${f.images} img`)
      if (f.videos) parts.push(`${f.videos} vid`)
      if (!parts.length) parts.push('sin archivos compatibles')
      const del = el('button', { class: 'btn icon', type: 'button', 'aria-label': `Quitar ${f.name}`, title: 'Quitar' }, '×')
      del.onclick = () => this.removeFolder(f.id)
      return el('li', {}, el('span', { class: 'fname', title }, title), el('span', { class: 'fmeta' }, parts.join(' · ')), del)
    })
    this.folderList.replaceChildren(...(rows.length ? rows : [el('li', { class: 'none' }, 'Sin carpetas')]))
  }
}

/** True when dark text reads better than light text on this hex color (WCAG luminance). */
function isLight(hex: string): boolean {
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179
}

function el(tag: string, attrs: Record<string, string> = {}, ...children: (string | Node)[]) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  e.append(...children)
  return e
}
