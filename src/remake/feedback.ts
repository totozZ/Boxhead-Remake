// Build from known game fields only. Invitations and account data are never needed.
export function bindFeedback(details: () => string[]) {
  const version = document.querySelector<HTMLMetaElement>('meta[name="playtest"]')?.dataset.version;
  if (!version || !/^[0-9a-f]{8}$/.test(version)) return;
  const copy = document.querySelector<HTMLInputElement>('#feedback')!;
  const dialog = document.querySelector<HTMLDialogElement>('#feedback-copy')!;
  const field = dialog.querySelector('textarea')!;
  let timer: ReturnType<typeof setTimeout>;
  dialog.querySelector('input')!.onclick = () => dialog.close();
  copy.hidden = false;
  copy.onclick = async () => {
    const text = [
      'Boxhead 网页内测 · ' + version,
      new Date().toISOString() + ' · ' + innerWidth + '×' + innerHeight +
        (innerWidth > innerHeight ? ' 横屏' : ' 竖屏'),
      ...details(),
      '设备、系统和浏览器：',
      '网络环境：',
      '复现步骤：',
      '实际现象：',
      '预期表现：',
    ].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      copy.value = '反馈模板已复制';
      clearTimeout(timer);
      timer = setTimeout(() => { copy.value = '复制反馈模板'; }, 2000);
    } catch {
      if (!copy.getClientRects().length) return;
      field.value = text;
      dialog.showModal();
      field.select();
    }
  };
  return () => dialog.close();
}
