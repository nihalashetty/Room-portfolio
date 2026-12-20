export const github = 'https://github.com/nihalashetty'
export const projects = [
  {
    name: 'Forge',
    type: 'AI tooling',
    repo: 'Forge',
    text: 'I built a visual workflow editor for AI agents. It combines keyword and vector search, processes documents locally and connects tools via MCP.',
    stack: 'Python, FastAPI, React, TypeScript',
  },
  {
    name: 'Windows 10',
    type: 'Desktop replica',
    repo: 'windows-10-Folio',
    text: 'My first desktop in the browser. Explore files, move windows and minimize them to the taskbar. This lived on the monitor in my original 3D room.',
    stack: 'HTML, CSS, JavaScript',
    live: 'https://nihals-computer.netlify.app/',
  },
  {
    name: 'Tree Shaders',
    type: 'Interactive graphics',
    repo: 'tree-shaders',
    text: 'Grow a tree by scrolling. Watch its branches reach out, its colours change and the leaves fall. The GPU animates growth, wind and the seasons.',
    stack: 'WebGL 2, GLSL, JavaScript',
  },
]
export const email = 'nihalshetty48@gmail.com'
export const contacts = [
  ['Email', email, 'mailto:' + email],
  ['LinkedIn', 'Nihal A Shetty', 'https://www.linkedin.com/in/nihal-a-shetty/'],
  ['GitHub', 'nihalashetty', github],
  ['Instagram', 'nihal_a_shetty', 'https://www.instagram.com/nihal_a_shetty/'],
]
export const titles = {
  power: 'Power switch',
  notebook: 'Write a review',
  mac: 'Open computer',
  phone: 'View contacts',
  photo1: 'View photograph',
  photo2: 'View photograph',
  photo3: 'View photograph',
  arm: 'Drag to move lamp',
  shade: 'Drag to aim light',
  cord: 'Pull down for day or night',
  speaker: 'Play the radio',
  lamp: 'Switch lamp',
  leaves: 'Brush the leaves',
  mouse: 'Drag to steer cursor',
  rider: 'Play as the red panda',
  keys: 'Try the keyboard',
  coffee: 'Warm coffee',
}
export function openLink(url) {
  if (url.startsWith('mailto:')) location.href = url
  else window.open(url, '_blank', 'noopener,noreferrer')
}
