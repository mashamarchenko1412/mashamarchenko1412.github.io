/* До первой отрисовки: классы, с которых начинаются анимации первого экрана.
   Отдельным файлом, а не в самой странице: правило безопасности в .htaccess не пускает встроенные скрипты. */
(function () {
  var c = document.documentElement.classList;
  c.add('m-enter', 'mo-js');
  setTimeout(function () { c.add('m-enter-done'); }, 700);
  setTimeout(function () { c.add('mo-safe'); }, 2500);
})();
