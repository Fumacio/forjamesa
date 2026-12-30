# ForjaMesa

Mesa virtual para jugar campañas y combates de **D&D 5e** desde el navegador, en tiempo real con tus jugadores.

## Funciones

- **Demo**: el botón *Probar la demo* del inicio abre un combate ya armado, con nueve personajes. Cada visita recibe su propia mesa; no se guarda y se borra tras 12 horas sin uso.
- **Campañas**: crea una campaña (eres el DM) y comparte el código de 6 letras o el enlace. Los jugadores entran con su nombre y pueden protegerlo con un PIN desde *Invitar*; el DM puede quitar un PIN olvidado.
- **Guía de la primera partida**: en una campaña vacía, el DM ve los pasos para prepararla (escenario, personajes, invitación, enemigos, combate). Se marcan solos y la guía se reabre desde `?`.
- **En el celular** se muestra una vista por vez, con una barra abajo: *Mapa*, *Turno*, *Dados* y *Ficha*. Al apuntar un conjuro de área salta al mapa y después vuelve.
- **Tablero**: mapa con grilla, imagen de fondo subida por el DM, zoom y desplazamiento, fichas arrastrables, regla de distancias (pies y metros) y señales (ping) visibles para todos.
- **Vista 3D** (botón `3D` del tablero, con [three.js](https://threejs.org)): el mapa como losa sobre una mesa de madera, miniaturas con peana y medallón, sombras, niebla en bloques y cámara orbital (arrastrar para mover, clic derecho para girar, rueda para acercar, o los botones de giro). Funcionan mover fichas, regla, señales y pincel de niebla. Se descarga solo al activarla.
- **Miniaturas 3D animadas**: cada una de las 33 razas tiene su propio cuerpo (en ropa interior mientras no hay clase) y cada clase le pone su ropa y su equipo, armados sobre los modelos y las animaciones de **KayKit Adventurers** (CC0). La ficha muestra la miniatura y permite usar el retrato en su lugar. Caen tumbadas al llegar a 0 PG. Los enemigos humanoides y no muertos usan las figuras de KayKit teñidas; lobos, osos, ratas, arañas, lechuzoso, dragón y cubo gelatinoso usan un modelo propio porque la librería no los incluye.
- **Editor de mapas** (DM, como el de QuarkMat): panel lateral con *Terrenos* (16 texturas con buscador y categorías; en modo *Pintar zonas* se pinta otro suelo con un pincel por encima del terreno base, por ejemplo un camino de adoquín sobre tierra, con goma para borrar; o tu propia imagen, que ocupa todo el tablero y ajusta columnas y filas detectando su cuadrícula), *Escenas* preajustadas que colocan terreno y atrezo de una vez (taberna, cripta, sala del trono, campamento bandido, claro del bosque, cementerio, cueva del tesoro, camino de emboscada), *Atrezo* y *Ajustes* (agrandar o achicar el mapa manteniendo la proporción, ±1 fila o columna, ajustar a la imagen).
- **Atrezo**: 57 objetos en tres categorías — taberna (mesas con comida, sillas, taburetes, bancos, barriles, toneles, camas, estanterías, velas, faroles…), mazmorra (cofres, baúles, oro, columnas, altar, ataúd, lápidas, muros, puertas, escaleras, antorchas, estandartes, escombros, cripta…) y exterior (árboles, rocas, troncos, tienda, carretilla, armero, diana, valla, calabaza…). En 3D usan los modelos detallados de los packs **KayKit** de Kay Lousberg (CC0); los pocos sin modelo usan uno procedural. Se ven como íconos en 2D y se pueden girar, cambiar de tamaño, ocultar o quitar.
- **Niebla de guerra**: el DM destapa salas enteras con un toque, o revela y cubre casillas con pincel; los jugadores no ven lo que hay en zonas ocultas.
- **Combate**: iniciativa automática (tirada del servidor), orden de turnos, rondas, daño/curación con PG temporales, estados (condiciones 5e), salvaciones de muerte, aviso de concentración, fichas ocultas y dificultad del encuentro según PX.
- **Turnos con límites**: cada ficha tiene acción, acción adicional, reacción y movimiento según su velocidad. El servidor rechaza lo que ya no se puede hacer: ataques de más, dos conjuros con espacio en el turno, objetivos fuera de alcance o pasos que no alcanzan. Al arrastrar se marca la zona a la que llega. El DM puede devolver lo gastado, recolocar fichas con Mayús o desactivar los límites.
- **Personajes**: hoja con raza, clase, subclase, características, salvaciones, habilidades, CA, PG, velocidad, ataques, conjuros y rasgos. Los rasgos de clase, subclase, raza y nivel aparecen solos, y hay una biblioteca con buscador para agregar otros, dotes incluidas, o escribir propios. Recursos (ki, furia, inspiración, puntos de hechicería, canalizar divinidad…) con descanso corto y largo. Cada jugador edita solo sus fichas.
- **Importar de Nivel20**: en la ficha se copia todo (Ctrl+A, Ctrl+C) y se pega (Ctrl+V) en cualquier parte de la mesa; sirve también con fichas privadas. Muestra un resumen y el personaje se crea al momento; antes se puede corregir cualquier parte. Con el favorito «Copiar ficha» se copian todas las pestañas, los conjuros y el retrato en un clic.
- **Bestiario**: las 317 criaturas del SRD 5.1 en español, con buscador por nombre, tipo y valor de desafío, y criaturas propias. Al añadirlas se tiran sus PG.
- **Reacciones**: cuando alguien puede reaccionar, la mesa se detiene y le abre una ventana antes de aplicar el golpe o el movimiento: ataque de oportunidad, Escudo, Absorber elementos, Reprensión infernal, Contrahechizo, Esquiva asombrosa y otras. Si acepta, se gasta su reacción (y el espacio); a los 20 segundos cuenta como «no». Se puede pedir que responda siempre igual. El DM contesta por los monstruos y por quien no está conectado.
- **Efectos que duran**: auras que se mueven con quien las lanza (Espíritus guardianes daña y frena a los enemigos al entrar o al empezar su turno), muros, nubes, oscuridad y armas espirituales quedan dibujados en el mapa 2D y 3D hasta que terminan o se pierde la concentración. Las invocaciones entran como fichas de quien las llama, con su iniciativa.
- **Conjuros**: la barra del mapa los muestra por nivel, separados en preparados y sin preparar, con los espacios que quedan. Al lanzar uno se eligen los objetivos y el servidor gasta la acción y el espacio, tira ataque, salvaciones y daño, aplica el resultado (si lanza el DM) y se ve el efecto en el mapa. El libro de conjuros permite prepararlos, filtrarlos y buscarlos.
- **Chat y dados**: `/r 2d20kh1+5 # sigilo`, `/gr` (tirada secreta del DM), `/w` (mensaje privado al DM; el DM usa `/w Nombre: texto` para escribirle solo a un jugador), bandeja de dados con ventaja/desventaja. Las tiradas se hacen en el servidor con un generador criptográfico. Pueden ser públicas o privadas: todos oyen los dados, y en las públicas caen dados 3D numerados sobre el mapa (o sobre la mesa en 3D) mostrando arriba el resultado real. Cada jugador elige la skin de sus dados (marfil, obsidiana, rubí, zafiro, esmeralda, amatista, hueso u oro) y los demás la ven igual.
- **Diario**: un único documento por campaña; se abre al costado con el botón Diario, se escribe directamente y se guarda solo. El DM decide si los jugadores pueden leerlo.
- **Paneles laterales**: Personajes, Bestiario y Diario se abren al costado del tablero, que siempre queda visible.
- **Vaciar el mapa** (Editor de mapas → Ajustes): quita fichas, atrezo y terreno pintado, conservando hojas de personaje y bestiario.
- **Comodidad en partida** (ideas tomadas de Foundry VTT, Roll20, Owlbear Rodeo y Fantasy Grounds):
  - Los personajes y las criaturas se arrastran desde su lista al mapa, en 2D y en 3D, y caen en la casilla donde se sueltan.
  - Barra de acciones sobre el tablero con lo que le queda del turno, sus recursos y pestañas de acciones, conjuros, rasgos y pruebas, más un interruptor de ventaja/desventaja. Con la ☆ de cada tarjeta se arma una pestaña *Favoritos* por personaje.
  - Charlotte, la mascota de la mesa, baila abajo a la izquierda. Viene oculta; se muestra con el botón de la patita.
  - La cámara sigue el turno; un clic en la iniciativa centra la ficha. Atajo `C` para centrar.
  - Aviso de "¡Es tu turno!" con sonido opcional y título de pestaña parpadeante.
  - Con una ficha seleccionada, cada tirada de daño del chat ofrece *Daño*, *½*, *×2* y *Curar* para aplicarla.
  - PG rápidos: escribe `7`, `-7` o `+5` y pulsa Intro.
  - Estados con duración en rondas que caducan solos al empezar el turno de la ficha.
  - Distancia recorrida (pies y metros) mientras arrastras una ficha.
  - Atajos: `N`/`B` turno siguiente/anterior (DM), `Intro` para escribir en el chat, `?` para la ayuda.
  - *Ver como jugador*: el DM abre la mesa tal como la ve cada jugador (`/c/<id>?jugador=Nombre`).
- Barra de combate: eliges un ataque, conjuro o rasgo y haces clic en el enemigo en el mapa. Muestra quién está al alcance y por qué no se llega a los demás. Las áreas de conjuro se ven sobre el mapa antes de lanzarlas.
- Deshacer y rehacer del DM (`Ctrl+Z` / `Ctrl+Y`), menú con clic derecho en cada ficha y selección múltiple (`Ctrl+clic` o `Ctrl+arrastrar`) para mover o dañar varias a la vez.
- Paredes (`W`), puertas (`D`) y visión (pestaña *Paredes y niebla* del editor): los jugadores solo ven lo que ven sus personajes, y lo ya explorado queda en penumbra. Las puertas pueden cerrarse con llave (se fuerzan o se abren con ganzúa, con la dificultad que ponga el DM) o ser secretas.
- Luz del lugar: con luz, en penumbra o a oscuras. Antorchas, velas, faroles y hogueras alumbran solas, y cada ficha puede llevar su luz.
- Trampas (pestaña *Trampas* del editor): nueve modelos que se pueden ajustar. Están ocultas hasta que alguien las nota con su Percepción pasiva, las encuentra con la acción *Buscar* o las pisa; entonces la mesa tira el ataque o la salvación y aplica el daño. Al lado de una se puede intentar desactivarla.
- Varios mapas por campaña: el DM prepara uno mientras el grupo juega en otro y lo lleva cuando quiere.
- Encuentros guardados en el bestiario, para ponerlos en la mesa con un clic.
- Inventario con peso y monedas en cada ficha, botín del grupo para repartir y asistente para subir de nivel: dado de golpe, subclase, mejoras o dotes, conjuros y multiclase, paso a paso.
- Sonido: golpes, críticos, curas, puertas, trampas y conjuros según su elemento; ambientes (lluvia, hoguera, taberna, tambores…), cuatro músicas y la que suba el DM. Cada mapa puede tener su mezcla al llegar y otra para el combate. Cada uno elige su volumen de música y de efectos.
- Copias de seguridad: descargar la campaña, cargarla en otra mesa o volver a una copia automática.
- Los jugadores ven el estado de salud aproximado de los enemigos (ileso, herido, malherido…), no sus PG ni su CA.

## Uso

Requiere Node.js 20 o superior.

```bash
npm install
npm run dev        # web en http://localhost:5173 (API en el puerto 3001)
```

Producción (un solo proceso sirve la web y la API):

```bash
npm run build
PORT=8080 npm start
```

Otros comandos: `npm test` (pruebas de dados, reglas de combate, turnos e importación) y `npm run typecheck`.

### Variables de entorno

| Variable   | Uso                                                      | Por defecto |
| ---------- | -------------------------------------------------------- | ----------- |
| `PORT`     | Puerto en producción                                     | `3001`      |
| `API_PORT` | Puerto de la API en desarrollo (Vite lo usa como proxy)  | `3001`      |
| `DATA_DIR` | Carpeta donde se guardan campañas e imágenes subidas     | `./data`    |
| `DATABASE_URL` | Postgres donde se copian campañas e imágenes (para hostings cuyo disco se borra) | vacío (solo disco) |
| `FILE_QUOTA_MB` | Tope de imágenes y música guardadas en Postgres (Neon gratis da 0,5 GB) | `380` |
| `CLIENT_ORIGIN` | Servidor: orígenes de la web en otro host, separados por comas (admite `https://*.vercel.app`) | vacío |
| `VITE_API_URL` | Web (al compilar): dirección del servidor si está en otro host | vacío (mismo origen) |

### Publicar con Vercel (web) y Render (servidor)

1. **Base de datos**: creá un proyecto gratis en [Neon](https://neon.tech) y copiá su cadena de conexión. El servidor guarda ahí las campañas y las imágenes, porque el disco del plan gratis de Render se borra al reiniciar.
2. **Render**: *New → Web Service* con este repositorio, plan gratis, compilación `npm ci`, inicio `npm start` y comprobación de salud `/api/health`. Completá `DATABASE_URL` con la cadena de Neon y `CLIENT_ORIGIN` con la dirección de la web, por ejemplo `https://forjamesa.vercel.app`. En el plan gratis el servidor se duerme tras 15 minutos sin uso y tarda cerca de un minuto en despertar.
3. **Vercel**: importá el repositorio. En *Environment Variables* agregá `VITE_API_URL` con la dirección de Render, por ejemplo `https://forjamesa-api.onrender.com`.
4. Entre las 16 y las 2 (hora de Argentina) el servidor se avisa a sí mismo cada 10 minutos para no dormirse; fuera de esa franja se duerme y lo despierta la primera visita. Podés cambiarla en Render con `KEEP_AWAKE_HOURS`, por ejemplo `18-24`, o `no` para desactivarla. Las 750 horas gratis del mes se reparten entre todos los servicios de la cuenta: si se agotan, Render los suspende a todos hasta el mes siguiente.
5. Si Render te da otra dirección, cambiala también en `vercel.json` (sirve las imágenes subidas desde el mismo dominio de la web).

## Arquitectura

```
shared/   tipos, motor de dados, reglas 5e y bestiario SRD (usados por servidor y cliente)
server/   Express + Socket.IO; reducer de acciones con permisos y guardado en JSON
src/      React + Vite: inicio, mesa (tablero, iniciativa, chat), personajes, bestiario y diario
```

El servidor es la fuente de verdad: los clientes envían acciones (`token/move`, `combat/next`, `chat/roll`…), el servidor las valida según el rol (DM o jugador), las aplica y manda a cada cliente su vista filtrada: entera al entrar y después solo lo que cambió (`shared/patch.ts`). Las campañas se guardan en `DATA_DIR/campaigns/<id>.json`.

**Acceso de DM**: al crear la campaña, el navegador guarda una clave secreta. Para abrir la campaña como DM en otro dispositivo, usa el *enlace secreto de DM* del botón «Invitar». Ahí también se crea un *código de recuperación*, que devuelve el acceso desde «Recuperar una campaña que dirijo» en el inicio si se borran los datos del navegador.

## Licencia del contenido y créditos

- **Criaturas y condiciones**: System Reference Document 5.1 de Wizards of the Coast, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Reglas y criaturas** (`shared/srdMore.json`): esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 («SRD 5.1») de Wizards of the Coast LLC, que está disponible en https://dnd.wizards.com/es/resources/systems-reference-document. El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en https://creativecommons.org/licenses/by/4.0/legalcode.es.
- **Íconos** (`public/icons`): [game-icons.net](https://game-icons.net), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Autores en `public/icons/CREDITOS.txt`. Se les quitó el fondo para usarlos como máscara de color. Se vuelven a descargar con `node scripts/fetch-icons.mjs`.
- **Texturas de mapas** (`public/textures`): [Poly Haven](https://polyhaven.com), CC0. Lista en `public/textures/CREDITOS.txt`; script `node scripts/fetch-textures.mjs`.
- **Modelos 3D** (`public/models`): packs KayKit Dungeon Remastered, Halloween Bits, Medieval Hexagon, Character Pack Adventurers y Skeletons de [Kay Lousberg](https://www.kaylousberg.com), CC0. Se vuelven a descargar con `node scripts/fetch-models.mjs` y `node scripts/fetch-characters.mjs` (este último deja solo las animaciones de reposo y caída).
- **Portada**: *Carta Marina* de Olaus Magnus (1539), dominio público, vía Wikimedia Commons.
- **Tipografías**: IM Fell English y Alegreya Sans (Google Fonts, SIL Open Font License).

ForjaMesa no está afiliado a Wizards of the Coast.
