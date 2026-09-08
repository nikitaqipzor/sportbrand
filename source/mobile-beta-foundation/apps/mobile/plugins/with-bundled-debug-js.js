const { withAppBuildGradle } = require("expo/config-plugins");

/**
 * Кладёт JS-бандл внутрь debug-сборки.
 *
 * По умолчанию react-native не упаковывает бандл в debug-вариант: он ждёт
 * запущенный Metro. Приложение, установленное из такого APK, показывает
 * «Make sure you're running Metro or that your bundle 'index.android.bundle' is
 * packaged correctly» и дальше не идёт. Именно это и происходило: E2E ни разу
 * не дошёл до первого экрана, а APK из артефакта нельзя было просто поставить
 * и открыть.
 *
 * Пустой debuggableVariants означает «бандлить все варианты». Debug остаётся
 * debug — с ним по-прежнему работают cleartext-запросы к локальному API и
 * подпись отладочным ключом, — но запускается сам по себе.
 */
const withBundledDebugJs = (config) =>
  withAppBuildGradle(config, (modified) => {
    const gradle = modified.modResults.contents;
    if (gradle.includes("debuggableVariants = []")) return modified;

    const anchor = "react {";
    if (!gradle.includes(anchor)) {
      // Шаблон изменился — молча собрать APK без бандла хуже, чем упасть здесь.
      throw new Error("with-bundled-debug-js: в app/build.gradle нет блока react {}");
    }

    modified.modResults.contents = gradle.replace(
      anchor,
      `${anchor}\n    // Бандлить и debug тоже: APK обязан запускаться без Metro.\n    debuggableVariants = []\n`
    );
    return modified;
  });

module.exports = withBundledDebugJs;
