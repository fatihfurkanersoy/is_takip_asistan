; Kurulum dosyasının ekleri. Eski program klasörünü electron-builder zaten tamamen siler, kayıtlar ondan ayrı durur.

!macro customInstall
  ; Damga yoksa program ilk açılışta kendi klasörünü de boşaltır (src/main/update.ts), aynı sürüm yeniden kurulsa bile.
  Delete "$APPDATA\${PRODUCT_NAME}\sistem\surum"
  ; electron-builder, kendini güncelleyen programlar için kurulum dosyasının bir kopyasını (98 MB) bırakır. Asistan onu kullanmaz.
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\asistan-updater"
!macroend

!macro customUnInstall
  ; Program kaldırılınca “Windows açılınca başlat” kaydı da kalkar. Güncellemede durur.
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
  ${endIf}
!macroend
