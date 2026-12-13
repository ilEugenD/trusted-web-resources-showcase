# Сборка Android

## Требования

- Node.js 22 или новее, npm.
- Android Studio 2025.2.1 или новее.
- JDK 21 для Gradle.
- Android SDK Platform 36, Build-Tools, Platform-Tools.

Нативный проект находится в android/. Зависимости зафиксированы в package-lock.json. Локальный путь SDK хранится в android/local.properties и задаётся Android Studio на компьютере сборки.

## Подготовка и проверки

В корне проекта:

~~~powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
~~~

## Запуск веб-версии

~~~powershell
npm.cmd run dev
~~~

Для локального просмотра исходников без установки npm-пакетов доступна команда node scripts/serve.mjs; адрес — http://127.0.0.1:4173. Сервер используется для разработки, установленному APK он не требуется.

## Сборка APK

~~~powershell
npm.cmd run android:sync
npm.cmd run android:open
~~~

android:sync выполняет веб-сборку и синхронизацию Android-ресурсов. В Android Studio выберите Gradle JDK 21 в Settings → Build, Execution, Deployment → Build Tools → Gradle. Затем соберите APK средствами IDE.

Для PowerShell задайте JAVA_HOME на папку установленного JDK 21:

~~~powershell
$env:JAVA_HOME = 'C:\Path\To\JDK21'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
cd android
.\gradlew.bat assembleDebug
~~~

Результат: android/app/build/outputs/apk/debug/app-debug.apk.

## Распространение

Отладочный APK предназначен для проверки. Подписанный выпуск создаётся в Android Studio через Generate Signed App Bundle or APK. Ключ и пароль хранятся отдельно от исходников и не включаются в архив проекта.

Отображаемая версия задаётся versionName, служебный номер сборки — versionCode в android/app/build.gradle. Для последующих установок поверх приложения versionCode должен возрастать; appId и ключ подписи сохраняются. Версия package.json и подпись в экране настроек должны соответствовать versionName.

## Конфигурация

appId: ru.selskykabinet.mobile. webDir: dist. Android scheme: https. minSdkVersion: 26. Android Backup: отключён.

Команда android:add предназначена только для создания отсутствующей папки android. В составе проекта она уже присутствует.

## Документация платформы

- Node.js: https://nodejs.org/
- Android Studio: https://developer.android.com/studio
- Capacitor: https://capacitorjs.com/docs/
