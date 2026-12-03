'use strict';

const pick = document.querySelector('#pick');
const replace = document.querySelector('#replace');
const fileInput = document.querySelector('#file');
const viewport = document.querySelector('#viewport');
const empty = document.querySelector('#empty');
const frame = document.querySelector('#frame');
const photo = document.querySelector('#photo');
const placement = document.querySelector('#placement');
const logo = placement.querySelector('img');
const dimensions = document.querySelector('#dimensions');
const size = document.querySelector('#size');
const sizeValue = document.querySelector('#size-value');
const reset = document.querySelector('#reset');
const generate = document.querySelector('#generate');
const save = document.querySelector('#save');
const saveDialog = document.querySelector('#save-dialog');
const resultImage = document.querySelector('#result-image');
const share = document.querySelector('#share');
const shareStatus = document.querySelector('#share-status');
const download = document.querySelector('#download');
const status = document.querySelector('#status');
const previewMessage = document.querySelector('#preview-message');
const outputSize = document.querySelector('#output-size');

const MAX_EXPORT_EDGE = 4096;
const LOGO_ASPECT = 585 / 768;
const clamp = (value, maximum) => Math.max(0, Math.min(value, maximum));
let input;
let position = {x:0, y:0};
let output;
let selection = 0;
let revision = 0;
let drag;
let rendering = false;

function logoSize() {
  const {naturalWidth: width, naturalHeight: height} = input.image;
  const sizePixels = Math.min(width, height) * Number(size.value) / 100;
  return {width:sizePixels / width, height:sizePixels / LOGO_ASPECT / height};
}

function paintPosition() {
  if (!input) return;
  const bounds = logoSize();
  position.x = clamp(position.x, 1 - bounds.width);
  position.y = clamp(position.y, 1 - bounds.height);
  placement.style.left = `${position.x * 100}%`;
  placement.style.top = `${position.y * 100}%`;
  placement.style.width = `${bounds.width * 100}%`;
  placement.style.height = `${bounds.height * 100}%`;
}

function fitPreview() {
  if (!input) return;
  const {naturalWidth: width, naturalHeight: height} = input.image;
  const scale = Math.min((viewport.clientWidth - 28) / width, (viewport.clientHeight - 28) / height);
  frame.style.width = `${width * scale}px`;
  frame.style.height = `${height * scale}px`;
}

function discardOutput() {
  revision++;
  if (output) {
    if (saveDialog.open) closeSave();
    URL.revokeObjectURL(output.url);
    output = undefined;
    resultImage.removeAttribute('src');
    download.removeAttribute('href');
  }
  outputSize.hidden = true;
  frame.classList.remove('generated');
  previewMessage.textContent = '拖动 Logo 调整位置';
  status.textContent = '';
  updateActions();
}

function updateActions() {
  generate.hidden = Boolean(output);
  generate.disabled = !input || rendering;
  generate.classList.toggle('processing', rendering);
  generate.textContent = rendering ? '正在生成…' : '确认并生成';
  save.hidden = !output;
}

function restorePosition() {
  if (!input) return;
  const {naturalWidth: width, naturalHeight: height} = input.image;
  const margin = Math.min(width, height) * 0.04;
  position = {x:1 - logoSize().width - margin / width, y:margin / height};
  paintPosition();
  discardOutput();
}

async function selectPhoto(file) {
  if (!file) return;
  const index = ++selection;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    if (index !== selection) return URL.revokeObjectURL(url);
  } catch (_) {
    URL.revokeObjectURL(url);
    if (index === selection) status.textContent = '无法打开这张照片，请换用 JPG、PNG 或 WebP。';
    return;
  }

  if (input) URL.revokeObjectURL(input.url);
  input = {image, url, name:file.name.replace(/\.[^.]+$/, '') || '照片'};
  photo.src = url;
  empty.hidden = true;
  frame.hidden = false;
  replace.hidden = false;
  reset.disabled = false;
  size.disabled = false;
  size.value = '16';
  sizeValue.textContent = '16%';
  dimensions.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
  dimensions.hidden = false;
  restorePosition();
  fitPreview();
}

pick.addEventListener('click', () => fileInput.click());
replace.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  selectPhoto(file);
});
viewport.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  viewport.classList.add('drop-active');
});
viewport.addEventListener('dragleave', event => {
  if (!viewport.contains(event.relatedTarget)) viewport.classList.remove('drop-active');
});
viewport.addEventListener('drop', event => {
  event.preventDefault();
  viewport.classList.remove('drop-active');
  selectPhoto(event.dataTransfer.files[0]);
});
new ResizeObserver(fitPreview).observe(viewport);

size.addEventListener('input', () => {
  sizeValue.textContent = `${size.value}%`;
  paintPosition();
  discardOutput();
});
reset.addEventListener('click', restorePosition);

placement.addEventListener('pointerdown', event => {
  if (event.button !== 0 || drag || !input) return;
  const rect = frame.getBoundingClientRect();
  drag = {id:event.pointerId, x:event.clientX, y:event.clientY, start:{...position}, width:rect.width, height:rect.height};
  placement.setPointerCapture(event.pointerId);
  placement.classList.add('is-dragging');
});
placement.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  position.x = drag.start.x + (event.clientX - drag.x) / drag.width;
  position.y = drag.start.y + (event.clientY - drag.y) / drag.height;
  paintPosition();
  discardOutput();
});
placement.addEventListener('lostpointercapture', () => {
  drag = undefined;
  placement.classList.remove('is-dragging');
});
placement.addEventListener('keydown', event => {
  const directions = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
  if (!directions[event.key]) return;
  event.preventDefault();
  const [x,y] = directions[event.key];
  const step = event.shiftKey ? 10 : 2;
  position.x += x * step / frame.clientWidth;
  position.y += y * step / frame.clientHeight;
  paintPosition();
  discardOutput();
});

generate.addEventListener('click', async () => {
  if (!input || rendering) return;
  const current = revision;
  const {image, name} = input;
  const bounds = logoSize();
  const point = {...position};
  rendering = true;
  updateActions();
  status.textContent = '正在生成图片…';
  try {
    await logo.decode();
    const scale = Math.min(1, MAX_EXPORT_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    const width = canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', {alpha:false});
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    context.drawImage(logo, point.x * width, point.y * height, bounds.width * width, bounds.height * height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
    if (current !== revision) return;
    if (!blob) throw new Error('Empty image');
    const file = new File([blob], `${name}-加标.jpg`, {type:'image/jpeg'});
    output = {file,url:URL.createObjectURL(file)};
    resultImage.src = output.url;
    download.href = output.url;
    download.download = file.name;
    frame.classList.add('generated');
    previewMessage.textContent = '图片已生成';
    outputSize.textContent = `JPG · ${width} × ${height}`;
    outputSize.hidden = false;
    status.textContent = '成图已就绪。';
  } catch (_) {
    if (current === revision) status.textContent = '生成失败，请重试或换一张照片。';
  } finally {
    rendering = false;
    updateActions();
  }
});

function closeSave() {
  if (saveDialog.close) saveDialog.close();
  else saveDialog.removeAttribute('open');
}

save.addEventListener('click', () => {
  if (!output || saveDialog.open) return;
  share.hidden = !navigator.share || !navigator.canShare?.({files:[output.file]});
  shareStatus.textContent = '';
  if (saveDialog.showModal) saveDialog.showModal();
  else saveDialog.setAttribute('open', '');
});

document.querySelector('#close-save').addEventListener('click', closeSave);
share.addEventListener('click', async () => {
  if (!output) return;
  try {
    await navigator.share({files:[output.file]});
  } catch (error) {
    if (error.name !== 'AbortError') shareStatus.textContent = '系统分享暂时不可用，请长按图片或下载 JPG。';
  }
});
