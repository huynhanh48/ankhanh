/**
 * Opens a downloaded document in a new tab.
 * The tab is opened before the request is awaited, because a window.open after an await is treated
 * as a popup by browsers and silently blocked. If the popup is blocked the file is downloaded
 * instead, so the action always produces something for the user.
 */
export const openDocument = async (
  load: () => Promise<Blob>,
  options: { filename: string; onError: (error: unknown) => void },
): Promise<boolean> => {
  const tab = window.open('', '_blank');
  try {
    const blob = await load();
    const url = URL.createObjectURL(blob);
    if (tab) {
      tab.location.href = url;
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.download = options.filename;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch (error) {
    tab?.close();
    options.onError(error);
    return false;
  }
};


/** Downloads binary exports without opening a browser tab. */
export const downloadFile = async (load: () => Promise<Blob>, filename: string): Promise<void> => {
  const blob = await load();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
