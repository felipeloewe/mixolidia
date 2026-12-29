# Mixolidia

Aplicación para escuchar música propia, guardar varias versiones de cada canción, armar playlists y preparar setlists para tocar en vivo.

La misma interfaz funciona en el navegador y en Android: en el teléfono, abre Mixolidia en Chrome y usa **Instalar aplicación** o **Agregar a la pantalla de inicio**.

Mochy Music se revisó como referencia de reproductor. Su código es una app Android de streaming y no se incorporó aquí, porque Mixolidia trabaja con archivos propios, versiones y setlists.

## Qué incluye este corte

- Biblioteca de canciones, agrupada por estilo de música
- Catálogo de estilos y artistas, para elegirlos al crear una canción
- Varias versiones por canción, con carga de audio MP3, WAV, OGG, M4A, AAC, FLAC o WEBM
- URL de Spotify y de YouTube para escuchar cuando todavía no hay archivo
- Reproductor con cola
- Playlists para escuchar
- Setlists con nota de escenario y modo en vivo
- Datos de ejemplo, marcados como tales, para probar sin archivos propios
- Cuentas únicas, con aprobación del superadmin
- Workflows familiares y bandas, con admins que invitan integrantes
- Entrada con clave, recuperación de clave y código de acceso enviado por correo

La portada, el alta de cuentas y el ingreso viven en `mixolidia.cl`. Después de entrar, la biblioteca está en `playlist.mixolidia.cl`. Karaoke, en `karaoke.mixolidia.cl`, usa los mismos usuarios, workflows, bandas, canciones y playlists de Playlist. Cada canción se puede cantar sobre la pista o usar como ayuda de memoria para un cover en vivo, y una playlist se puede presentar con el mix DJ. Setlist, con covers y temas propios, está en `setlist.mixolidia.cl` y el superadmin habilita esa app por cuenta. En cada canción de Setlist se pueden subir hasta 10 pistas y reproducirlas juntas. Cada pista tiene volumen horizontal y dos columnas de graves, medios y agudos, cada una en una frecuencia distinta. También se puede subir un MP3 o un WAV y Music AI lo separa en pistas. Cada workflow, banda o espacio personal guarda su propia clave de Music AI y de Aiode, y quienes comparten ese espacio usan la misma conexión. Un admin la carga en Grupos. Si el espacio todavía no tiene el servicio, desde esa misma pantalla se puede crear la cuenta en Music AI o en Aiode. La clave no se vuelve a mostrar completa. Cada pista también se puede grabar desde el navegador y dejarla directo en el multitrack. En cada canción de Setlist, el estudio guarda la idea, la letra, el estilo, lo que les gusta, dónde necesitan ayuda y las versiones de ese texto. Aiode puede sumar batería, bajo o teclas junto a las pistas que ya están, sin reemplazarlas. Los correos salen desde `usuarios@mixolidia.cl`.

Los archivos de audio se guardan en la base de la aplicación, con un tope de 25 MB por versión. Si una canción no tiene archivo, se puede escuchar con el reproductor oficial de Spotify o de YouTube.

## Local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`.

## Publicación

La app declara Postgres en `cursor-app.json`. El build aplica `migrations/` y carga el repertorio de ejemplo solo si la biblioteca está vacía.

En el hosting de `playlist.mixolidia.cl` la app usa MySQL, con `MYSQL_HOST`, `MYSQL_DATABASE`, `MYSQL_USER` y `MYSQL_PASSWORD`. Las claves de Music AI y de Aiode se guardan cifradas por espacio. El proceso Node escucha solo en el servidor y Apache lo publica por HTTPS.
