import * as d3 from 'd3'
import { feature } from 'topojson-client'
import countriesTopology from 'world-atlas/countries-110m.json'
import './style.css'
import { destinations } from './destinations'

const app = document.querySelector('#app')
const photoModules = import.meta.glob('./photos/*/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
})

const photoLibrary = Object.entries(photoModules).reduce((library, entry) => {
  const [filePath, photoUrl] = entry
  const match = filePath.match(/\.\/photos\/([^/]+)\/(.+)$/)

  if (!match) {
    return library
  }

  const [, countryName, fileName] = match

  if (!library[countryName]) {
    library[countryName] = []
  }

  library[countryName].push({
    src: photoUrl,
    name: fileName,
  })

  return library
}, {})

Object.values(photoLibrary).forEach((photos) => {
  photos.sort((firstPhoto, secondPhoto) => {
    return firstPhoto.name.localeCompare(secondPhoto.name, undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  })
})

const defaultPanelContent = `
  <div class="content-card content-card-empty">
    <p class="eyebrow">Travel 2027</p>
    <h1>Pick a destination on the globe</h1>
    <p>
      Only countries you add to <code>src/destinations.js</code> are clickable.
      Add photos inside <code>src/photos/Country Name/</code> and they will appear here automatically.
    </p>
  </div>
`

app.innerHTML = `
  <main class="app-layout">
    <section class="panel panel-left">
      <div class="panel-frame">
        <div class="panel-copy">
          <h1>John + Hannah 2027</h1>
        </div>
        <div class="globe-stage">
          <svg class="globe-svg" aria-label="Interactive world globe"></svg>
        </div>
        <p class="globe-status">Ready to explore</p>
      </div>
    </section>
    <section class="panel panel-right">
      <div class="panel-frame panel-frame-right">
        <div class="content-region">${defaultPanelContent}</div>
      </div>
    </section>
  </main>
`

const contentRegion = document.querySelector('.content-region')
const globeStatus = document.querySelector('.globe-status')
const globeHint = document.querySelector('.globe-hint')
const svg = d3.select('.globe-svg')
const globeStage = document.querySelector('.globe-stage')

const availableCountries = new Set(Object.keys(destinations))
const countries = feature(
  countriesTopology,
  countriesTopology.objects.countries,
).features
const namedCountries = countries.filter((country) => country.properties?.name)

let selectedCountryName = ''
let hoveredCountryName = ''

function renderContent(countryName = '') {
  const destination = destinations[countryName]

  if (!destination) {
    contentRegion.innerHTML = defaultPanelContent
    return
  }

  const photos = photoLibrary[countryName] ?? []
  const displayName = destination.label ?? countryName

  if (!photos.length) {
    contentRegion.innerHTML = `
      <article class="content-card gallery-card">
        <h2>${displayName}</h2>
        <p class="gallery-empty">
          Add image files to <code>src/photos/${displayName}/</code> and reload the app.
        </p>
      </article>
    `
    return
  }

  const photoGridMarkup = photos
    .map((photo, index) => {
      const photoName = formatPhotoName(photo.name, displayName, index)

      return `
        <figure class="photo-tile">
          <img src="${photo.src}" alt="${photoName}" class="photo-image" />
        </figure>
      `
    })
    .join('')

  contentRegion.innerHTML = `
    <article class="content-card gallery-card">
      <h2>${displayName}</h2>
      <div class="photo-grid">${photoGridMarkup}</div>
    </article>
  `
}

function formatPhotoName(fileName, countryName, index) {
  const nameWithoutExtension = fileName.replace(/\.[^.]+$/, '')
  const readableName = nameWithoutExtension
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!readableName) {
    return `${countryName} photo ${index + 1}`
  }

  return `${countryName} ${readableName}`
}

function updateStatus(countryName = '') {
  if (countryName) {
    globeStatus.textContent = `Selected: ${countryName}`
    return
  }

  if (hoveredCountryName) {
    globeStatus.textContent = `Available: ${hoveredCountryName}`
    return
  }

  globeStatus.textContent = 'Ready to explore'
}

function createGlobe() {
  const projection = d3.geoOrthographic()
  const path = d3.geoPath(projection)
  const graticule = d3.geoGraticule10()

  const root = svg.append('g')
  const water = root.append('path').attr('class', 'globe-water')
  const graticulePath = root.append('path').attr('class', 'globe-graticule')
  const countryLayer = root.append('g').attr('class', 'country-layer')

  const countryPaths = countryLayer
    .selectAll('path')
    .data(namedCountries)
    .join('path')
    .attr('class', (country) =>
      availableCountries.has(country.properties.name)
        ? 'country country-selectable'
        : 'country',
    )
    .on('mouseenter', (_, country) => {
      const countryName = country.properties.name

      if (!availableCountries.has(countryName)) {
        globeHint.textContent = 'Hover a highlighted country to see its name.'
        return
      }

      hoveredCountryName = countryName
      globeHint.textContent = `Click to open ${countryName}`
      updateStatus()
      refreshCountryStyles()
    })
    .on('mouseleave', () => {
      hoveredCountryName = ''
      globeHint.textContent = 'Hover a highlighted country to see its name.'
      updateStatus()
      refreshCountryStyles()
    })
    .on('click', (_, country) => {
      const countryName = country.properties.name

      if (!availableCountries.has(countryName)) {
        return
      }

      selectedCountryName = countryName
      renderContent(countryName)
      updateStatus(countryName)
      refreshCountryStyles()
    })

  function refreshCountryStyles() {
    countryPaths
      .classed(
        'is-selected',
        (country) => country.properties.name === selectedCountryName,
      )
      .classed(
        'is-hovered',
        (country) => country.properties.name === hoveredCountryName,
      )
  }

  function draw() {
    const { width, height } = globeStage.getBoundingClientRect()
    const size = Math.min(width, height)

    svg.attr('viewBox', `0 0 ${width} ${height}`)

    projection
      .translate([width / 2, height / 2])
      .scale(size * 0.47)
      .precision(0.6)

    water.datum({ type: 'Sphere' }).attr('d', path)
    graticulePath.datum(graticule).attr('d', path)
    countryPaths.attr('d', path)
    refreshCountryStyles()
  }

  svg.call(
    d3.drag().on('drag', (event) => {
      const [longitude, latitude] = projection.rotate()
      const nextLongitude = longitude + event.dx * 0.35
      const nextLatitude = Math.max(-35, Math.min(35, latitude - event.dy * 0.35))

      projection.rotate([nextLongitude, nextLatitude])
      draw()
    }),
  )

  projection.rotate([-15, -18])

  const resizeObserver = new ResizeObserver(() => {
    draw()
  })

  resizeObserver.observe(globeStage)
  draw()
}

renderContent()
createGlobe()
