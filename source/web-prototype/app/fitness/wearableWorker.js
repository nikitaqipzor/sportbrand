import { readWatchFile } from "./wearableImport.js";

self.onmessage = async ({ data: { file, today } }) => {
  try {
    const data = await readWatchFile(file, today, (percent) =>
      self.postMessage({ percent }),
    );
    self.postMessage({ data });
  } catch (error) {
    // Do not surface low-level archive errors containing personal file names.
    const message = String(error?.message || "");
    self.postMessage({
      error:
        /^[А-ЯЁ]/.test(message) && message.length <= 200
          ? message
          : "Не удалось прочитать файл. Проверьте формат. Если архив защищён, распакуйте его и выберите CSV.",
    });
  }
};
