import { DELETE_ACCOUNT_CONFIRMATION } from "@athletica/api-client";

/**
 * Правила диалога удаления аккаунта.
 *
 * Удаление — единственная необратимая операция в продукте, поэтому подтвердить
 * его нужно двумя разными способами: набрать слово и ввести пароль. Галочки
 * недостаточно — по галочке промахиваются.
 */
export const CONFIRMATION_WORD = DELETE_ACCOUNT_CONFIRMATION;

/**
 * Что именно исчезнет. Список перечисляется на экране целиком, а не прячется
 * за словом «все данные»: человек имеет право знать, что он теряет, до того
 * как нажмёт кнопку.
 */
export const WHAT_DISAPPEARS = [
  "Журнал тренировок и все записанные подходы",
  "Программа тренировок и её история",
  "Профиль, цель, виды спорта и отмеченные ограничения",
  "Утренние чек-ины и посчитанная по ним готовность",
  "Занятия вне зала: плавание, велосипед, площадка"
];

export type DeleteFormState = { word: string; password: string };

export type DeleteReadiness = { ready: true } | { ready: false; reason: string };

/**
 * Готов ли диалог к отправке.
 *
 * Слово сверяется точно, без приведения регистра: набрать его — это и есть
 * подтверждение, а «удалить» строчными означало бы, что человек не читал.
 */
export function checkDeleteForm(form: DeleteFormState): DeleteReadiness {
  if (form.word.trim() !== CONFIRMATION_WORD) {
    return { ready: false, reason: `Наберите ${CONFIRMATION_WORD} заглавными, чтобы подтвердить` };
  }
  if (form.password === "") {
    return { ready: false, reason: "Введите пароль: без него аккаунт не удаляется" };
  }
  return { ready: true };
}

/**
 * Сообщение о неудаче.
 *
 * 403 здесь значит ровно одно — пароль не подошёл. Сервер отвечает именно им,
 * а не 401, потому что 401 клиент считает протухшим токеном и завершает
 * сессию: опечатка в пароле выкидывала бы человека из аккаунта.
 */
export function describeDeleteFailure(status: number | undefined, fallback: string): string {
  if (status === 403) return "Пароль не подошёл. Аккаунт на месте.";
  return fallback;
}
