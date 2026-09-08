/**
 * Локальный день человека в виде YYYY-MM-DD.
 *
 * Дату считает клиент и отправляет её явно: только устройство знает часовой
 * пояс своего владельца. Чек-ин, заполненный в половине первого ночи,
 * принадлежит тому дню, который называет человек, а не тому, который получился
 * у сервера в UTC.
 *
 * toISOString здесь использовать нельзя — он переводит в UTC и в вечерних
 * часовых поясах отдаёт завтрашний день.
 */
export function localDay(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
