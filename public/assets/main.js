const form = document.querySelector('#generator');
const generate = document.querySelector('#generate');
const errorMessage = document.querySelector('#form-error');
const result = document.querySelector('#result');
const longLink = document.querySelector('#long-link');
const copy = document.querySelector('#copy');
const status = document.querySelector('#status');
let copyResetTimer;

function keepOneSymbol(event) {
  if (event.isComposing) return;
  const input = event.currentTarget;
  const [symbol = ''] = event.data || input.value;
  if (input.value !== symbol) input.value = symbol;
}

for (const input of form.querySelectorAll('.symbol-field input')) {
  input.addEventListener('input', keepOneSymbol);
  input.addEventListener('compositionend', keepOneSymbol);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(form));

  generate.disabled = true;
  errorMessage.hidden = true;
  result.hidden = true;
  clearTimeout(copyResetTimer);
  copy.textContent = '复制';
  status.textContent = '';

  try {
    const response = await fetch('/api/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const data = await response.json();
    if (!response.ok) {
      errorMessage.textContent = data.error;
      errorMessage.hidden = false;
      return;
    }
    longLink.value = data.url;
    result.hidden = false;
    status.textContent = '长链接已生成';
  } catch {
    errorMessage.textContent = '生成失败，请重试';
    errorMessage.hidden = false;
  } finally {
    generate.disabled = false;
  }
});

copy.addEventListener('click', async () => {
  const url = longLink.value;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    if (result.hidden || longLink.value !== url) return;
    longLink.focus();
    longLink.select();
    if (!document.execCommand('copy')) {
      status.textContent = '长链接已选中，请手动复制';
      return;
    }
  }
  if (result.hidden || longLink.value !== url) return;

  clearTimeout(copyResetTimer);
  copy.textContent = '已复制';
  status.textContent = '已复制长链接';
  copyResetTimer = setTimeout(() => {
    copy.textContent = '复制';
    status.textContent = '';
  }, 2000);
});
