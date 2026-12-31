# Assinatura e versionamento dos APKs Android

O workflow `Build Android APK` define `versionCode` com `github.run_number`, mantendo o código de versão crescente entre execuções desse workflow.

## Secrets necessários para APKs atualizáveis

Configure os quatro secrets em **Settings → Secrets and variables → Actions**:

- `ANDROID_KEYSTORE_BASE64`: conteúdo do arquivo keystore (.jks/.keystore) codificado em Base64, sem quebras de linha.
- `ANDROID_KEYSTORE_PASSWORD`: senha do keystore.
- `ANDROID_KEY_ALIAS`: alias da chave de assinatura.
- `ANDROID_KEY_PASSWORD`: senha da chave.

Exemplo para gerar o Base64 em Linux/macOS: `base64 -w 0 release-key.jks` (em macOS, use `base64 release-key.jks | tr -d '\n'`). Guarde o arquivo original e as senhas num local seguro; nunca versione a keystore nem exponha os valores nos logs.

## Fallback sem secrets

Se qualquer um dos quatro secrets estiver ausente, o workflow gera um APK **debug** assinado pela chave temporária do runner. Isso permite validar e instalar o artefato de teste, mas **não garante atualização por cima** de um APK assinado por outra chave. Para distribuição e atualizações contínuas, configure todos os quatro secrets antes de publicar o APK release. Nunca use a chave debug como chave permanente.
