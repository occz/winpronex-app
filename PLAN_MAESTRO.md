# PLAN_MAESTRO — Winpronex

Aplicación de seguimiento de entrenamiento físico multiplataforma (**Web PWA + Android**), orientada a medir progreso en múltiples niveles con interfaz limpia inspirada en Hevy. Funciona **100 % offline (local-first)** sin requerir cuenta, con sincronización opcional en la nube y soporte bilingüe **Español / Inglés (ES / EN)** desde el inicio.

---

## 1. Stack Tecnológico y Despliegue

* **Frontend:** React + TypeScript + Vite
* **Estilos:** Tailwind CSS
* **Internacionalización (i18n):** `i18next` + `react-i18next` (persistencia de idioma en `localStorage`)
* **Drag & Drop:** `@dnd-kit/core` + `@dnd-kit/sortable` (soporte táctil y desktop)
* **Gráficos (Fase 3):** Recharts (o Chart.js)
* **Base de datos local (fuente única de verdad):** Dexie.js (IndexedDB)
* **Control de versiones:** Git + GitHub (repositorio `winpronex-app`)
* **Hosting Web (CI/CD):** Cloudflare Pages conectado al repositorio `winpronex-app` (build automático de Vite en cada `push` a `main`)
* **Empaquetado móvil:** Capacitor (Android)
* **Nube opcional (Fase 4):** Firebase (Google Auth + Firestore) mediante adaptador desacoplado, listo para migrar a **Supabase (PostgreSQL)**.

---

## 2. Arquitectura Local-First y Compatibilidad de Nube

La interfaz lee y escribe **exclusivamente** en Dexie.js. La sincronización ocurre a través de una interfaz única (`CloudSyncAdapter`) con los métodos `signInWithGoogle()`, `signOut()`, `pushChanges()` y `pullChanges()`.

### Reglas estrictas para migración futura (Firebase -> Supabase)
1. **Sin login obligatorio:** Por defecto el usuario opera offline con `user_id: null`. Al iniciar sesión con Google (opcional), los registros locales se vinculan al `user_id` y se sincronizan.
2. **IDs generados en el cliente:** Todas las entidades usan `UUID v4` (`crypto.randomUUID()`).
3. **Modelo plano (sin subcolecciones):** En Firestore cada entidad vive en su propia colección raíz replicando 1 a 1 las tablas SQL mediante claves foráneas (`routine_id`, `session_id`, etc.).
4. **Metadatos comunes obligatorios en todas las tablas:**
   * `id`: string (UUID v4)
   * `user_id`: string | null
   * `created_at`: string (ISO 8601)
   * `updated_at`: string (ISO 8601)
   * `deleted_at`: string | null (borrado lógico para sincronización segura)
   * `sync_status`: `'pending' | 'synced'`

---

## 3. Esquema de Base de Datos

Se define completo desde la Fase 1 en Dexie.js para evitar migraciones destructivas en fases posteriores.

### `exercises` (Catálogo precargado + personalizados)
* `id`
* `name`: string (nombre visible en ejercicios creados por el usuario o fallback)
* `i18n_key`: string | null (clave de traducción para ejercicios precargados; permite alternar su nombre entre ES y EN automáticamente)
* `muscle_group`: string (clave estándar traducible, ej. `chest`, `back`, `legs`, `core`)
* `type`: `'weight_reps' | 'bodyweight' | 'duration'`
* `met`: number (equivalente metabólico base para estimación calórica)
* `sec_per_rep`: number (duración estimada por repetición, default `4`, usado para proyecciones)
* `is_custom`: boolean

### `routines`
* `id`, `name`

### `routine_days` (Día A, Día B, Día C...)
* `id`, `routine_id`, `name`, `order_index`

### `routine_exercises`
* `id`, `routine_day_id`, `exercise_id`, `order_index`, `target_sets`

### `workout_sessions`
* `id`, `routine_day_id`, `started_at`, `finished_at`
* `duration_sec`: number
* `total_calories`: number
* `body_weight_snapshot`: number (congela el peso corporal del perfil al iniciar la sesión)

### `workout_sets`
* `id`, `session_id`, `exercise_id`, `set_number`
* `weight_kg`: number | null (en `bodyweight` guarda solo lastre adicional si existe)
* `reps`: number | null
* `duration_sec`: number | null (para ejercicios `duration`, ej. plancha)
* `estimated_1rm`: number | null
* `calories`: number
* `completed`: boolean
* `completed_at`: string | null

### `body_metrics`
* `id`, `recorded_at`
* `weight_kg`: number
* `height_cm`: number
* `waist_high_cm`: number
* `waist_mid_cm`: number
* `hip_cm`: number

---

## 4. Reglas de Negocio y Fórmulas

### 4.1 Internacionalización (EN / ES)
* **Switch global:** Ubicado en la barra superior **arriba a la derecha**, accesible en todas las pantallas para alternar entre `ES` y `EN` en tiempo real sin recargar la app.
* **Persistencia:** Guarda la elección en `localStorage` (si no existe, detecta el idioma del navegador con fallback a `ES`).
* **Alcance:** Traduce toda la interfaz, etiquetas, grupos musculares y nombres del catálogo precargado (`i18n_key`). Los textos ingresados manualmente por el usuario (rutinas, días, ejercicios propios) se conservan tal como fueron escritos.
* **Regla de desarrollo:** Ningún texto visible de la UI va hardcodeado; toda nueva fase actualiza en paralelo `es.json` y `en.json`.

### 4.2 Cálculo de 1RM (Fórmula de Epley)
* Aplica a ejercicios `weight_reps` y `bodyweight`.
* Si `reps === 1`: `1RM = peso_efectivo`
* Si `reps > 1`: `1RM = peso_efectivo * (1 + reps / 30)`
* **Peso efectivo:**
  * En `weight_reps`: `weight_kg`.
  * En `bodyweight`: `body_weight_snapshot + (weight_kg || 0)`.
* **Selección del 1RM de la sesión:** Al finalizar el ejercicio se toma el **mayor 1RM calculado** entre todas sus series completadas (no necesariamente la serie con mayor peso absoluto).
* **Ejercicios `duration` (ej. plancha):** No calculan 1RM; su métrica principal es la **mayor duración (segundos)**.

### 4.3 Estimación de Calorías y Proyecciones
*Nota: Sin pulsómetro, las calorías en entrenamiento de fuerza son una estimación consistente basada en el gasto del ejercicio entre sesiones propias, no una medición clínica.*
* **Ejercicios de fuerza (`weight_reps` y `bodyweight`) — independientes del reloj y de los descansos:**
  * **Peso efectivo (`peso_efectivo`):**
    * En `weight_reps`: `weight_kg` (sanitizado a `>= 0`).
    * En `bodyweight`: `body_weight_snapshot + max(0, weight_kg || 0)`.
  * **Dos componentes puros por serie completada:**
    1. **Costo metabólico y de estabilización por repetición:**
       `kcal_estabilizacion = reps * MET * 0.0012 * body_weight_snapshot`
    2. **Trabajo mecánico/metabólico por carga levantada (escalado por `MET`):**
       `kcal_carga = peso_efectivo * reps * 0.018 * (MET / 4.5)`
  * **Total por serie:** `kcal = kcal_estabilizacion + kcal_carga` (redondeado consistentemente a 1 decimal, `>= 0` y sin `NaN`; devuelve `0` si `reps <= 0`, `MET <= 0` o `body_weight_snapshot <= 0`).
  * **Propiedades garantizadas:** la misma serie (`peso × reps`) produce siempre las mismas calorías independientemente de la duración total de la sesión o el descanso entre series; levantar mayor carga en las mismas repeticiones siempre incrementa el gasto calórico.
* **Ejercicios `duration` (ej. plancha):**
  * **Tasa calórica:** `kcal_por_min = (MET * 3.5 * body_weight_snapshot) / 200`
  * **Calorías por serie completada (por segundos efectivos):** `kcal = kcal_por_min * (duration_sec / 60)` (devuelve `0` si `duration_sec <= 0`, `MET <= 0` o `body_weight_snapshot <= 0`).
* **Progreso por ejercicio (en vivo):**
  * Muestra al inicio: último 1RM registrado + calorías quemadas en ese ejercicio en la última sesión.
  * Calcula `kcal_faltantes = max(0, kcal_ultima_sesion - kcal_actuales_ejercicio)` y traduce ese faltante a **series o repeticiones estimadas** usando el rendimiento calórico por serie/rep del propio ejercicio (independiente del reloj y los descansos en fuerza).
* **Progreso global de la rutina (en vivo):**
  * Compara calorías acumuladas en la sesión actual vs. `total_calories` de la última sesión completada del mismo `routine_day_id`.
  * Muestra: ejercicios / series / repeticiones estimadas faltantes para alcanzar esa marca y **tiempo restante estimado** (calculado con el ritmo promedio histórico o actual, sin alterar en absoluto el valor de las calorías).

### 4.4 Cronómetros
* **Cronómetro global:** Arranca al iniciar la rutina y corre hasta presionar "Finalizar entrenamiento".
* **Cronómetro entre series:** Arranca automáticamente desde `00:00` hacia arriba cada vez que el usuario tilda una serie (`completed = true`). Se reinicia al tildar la siguiente serie. No bloquea ni impone límites.

### 4.5 Perfil Corporal (Indicadores Objetivos)
* Registra únicamente: **Peso (kg), Altura (cm), Cintura alta (cm), Cintura media (cm) y Cadera (cm)**.
* Sin cálculos derivados (sin IMC ni índices automáticos) y sin juicios de valor ("bueno/malo").
* Cada actualización muestra valor actual, delta contra el registro anterior y delta acumulado contra el registro inicial.

### 4.6 Flujo de GitHub y Despliegue Continuo
* **Repositorio único:** `winpronex-app` en GitHub.
* **Actualización controlada por calidad:** Solo se realiza `commit` y `git push` a `main` cuando el **Agente Verificador** emite veredicto **Aprobado**.
* **Publicación automática:** Cloudflare Pages monitorea la rama `main` de `winpronex-app`, ejecuta `npm run build` y despliega la carpeta `dist/`.

---

## 5. Arquitectura de Pantallas

* **Header Global:** Nombre/logo de **Winpronex** a la izquierda y **switch EN / ES** fijo arriba a la derecha en toda la app.

1. **Rutinas (Inicio):**
   * Vista limpia de días configurados (**Día A, Día B, Día C...**).
   * Botón para iniciar entrenamiento del día.
   * Editor de rutina: buscador sobre el catálogo precargado (que busca en el idioma activo), creación de ejercicios propios, agregado/eliminación y **reordenamiento drag & drop** (tanto de días como de ejercicios).
2. **Entrenamiento Activo:**
   * **Barra fija de sesión:** Cronómetro global + barra/resumen de calorías actuales vs. última sesión + ejercicios/series/reps y tiempo restante estimado.
   * **Cronómetro entre series:** Indicador visible y discreto que cuenta hacia arriba al marcar cada serie.
   * **Tarjeta por ejercicio:**
     * Encabezado: Nombre del ejercicio, último 1RM calculado, calorías de la última vez y series/reps faltantes para superarla.
     * Tabla estilo Hevy: `Serie | Anterior | kg | reps | ✓` (adaptada a `Tiempo` en ejercicios `duration` y lastre opcional en `bodyweight`).
   * **Cierre:** Resumen con los 1RM máximos alcanzados por ejercicio y calorías totales.
3. **Registros y Récords:**
   * **Historial:** Listado cronológico de sesiones completadas con acceso al detalle de series y cargas.
   * **Récords (PRs):** Mejores marcas históricas por ejercicio (mayor 1RM Epley, mayor peso levantado, mejor duración en isométricos).
4. **Mi Perfil:**
   * Formulario rápido de carga de las 5 medidas con fecha.
   * **Monitor Global:** Panel comparativo con la evolución objetiva de los 5 indicadores en conjunto (variación porcentual o normalizada desde el inicio).
   * **Monitores Individuales:** Gráfico de línea e historial de deltas por cada medida.
   * *(Fase 4)* Sección de cuenta: botón "Conectar con Google" y estado de sincronización.

---

## 6. Estructura de Carpetas Sugerida

```text
winpronex-app/
├── PLAN_MAESTRO.md
├── public/
│   └── _redirects           # Fallback SPA para Cloudflare Pages (/* /index.html 200)
├── src/
│   ├── i18n/
│   │   ├── index.ts         # Configuración i18next + detección/persistencia
│   │   ├── es.json          # Traducciones UI + catálogo precargado (ES)
│   │   └── en.json          # Traducciones UI + catálogo precargado (EN)
│   ├── db/
│   │   ├── database.ts      # Definición de tablas Dexie.js
│   │   ├── seedExercises.ts # Catálogo inicial precargado con METs e i18n_key
│   │   └── repositories/    # CRUD encapsulado (routines, sessions, metrics)
│   ├── domain/
│   │   ├── formulas.ts      # 1RM Epley, calorías por peso, proyecciones
│   │   └── types.ts         # Interfaces TypeScript compartidas
│   ├── sync/
│   │   ├── CloudSyncAdapter.ts  # Interfaz desacoplada
│   │   └── firebaseAdapter.ts   # Implementación Fase 4 (reemplazable por supabaseAdapter.ts)
│   ├── components/          # UI reutilizable (header con switch EN/ES, timers, tablas, DnD)
│   ├── pages/
│   │   ├── RoutinesPage.tsx
│   │   ├── WorkoutPage.tsx
│   │   ├── RecordsPage.tsx
│   │   └── ProfilePage.tsx
│   └── App.tsx
```

---

## 7. Estado de Fases Implementadas

* **Fase 1 (MVP Local-First):** Esquema completo de las 7 tablas en Dexie.js, seed idempotente de 32 ejercicios, i18n ES/EN en tiempo real, Constructor de Rutinas con drag & drop táctil/desktop (`@dnd-kit`) y Entrenamiento Activo con cronómetros y columna `Anterior`.
* **Fase 2 (Motor de Progreso, Calorías y Récords):** Motor puro `src/domain/formulas.ts` (1RM Epley, peso efectivo, calorías ajustadas por peso corporal, proyecciones en vivo y tiempo restante estimado), resumen al cierre y pantalla completa de `Registros y Récords`.
* **Fase 3 (Mi Perfil y Monitores Corporales):** Repositorio `bodyMetricsRepository`, lógica objetiva `bodyMetricsLogic` (solo 5 medidas, sin derivados ni juicios de valor), Monitor Global normalizado (`0 %`) y Monitores Individuales con Recharts integrados con `body_weight_snapshot`.
* **Fase 4 (Sincronización en la Nube, PWA y Android):** Adaptador desacoplado `CloudSyncAdapter` + `firebaseAdapter` (colecciones raíz planas + `firestore.rules`), `SyncService` incremental con last-write-wins, PWA (`vite-plugin-pwa` + manifest + íconos) y proyecto nativo Android con Capacitor.
* **Fase 5 (Hardening de Uso Real, Backup Local y CI Android):**
  * Persistencia automática del borrador de entrenamiento activo con recuperación tras recarga, cronómetros sincronizados por timestamps reales (`visibilitychange` / `focus`) y Screen Wake Lock API opcional (`useWakeLock`).
  * Edición inline de series históricas con recálculo automático de 1RM/calorías y borrado lógico de sesiones en `RecordsPage`.
  * Respaldo local JSON (Exportar / Importar con validación previa estricta y marcado `sync_status: 'pending'`) en `ProfilePage`.
  * Bridge nativo de Google Sign-In para Android (`@capacitor-firebase/authentication` v9 con `skipNativeAuth: true` e intercambio de `idToken` en `firebaseAdapter.ts`).
  * Pipeline CI en GitHub Actions (`.github/workflows/ci-and-android.yml`) con verificación web (`tsc`, Vitest, build PWA) y compilación automática de `app-debug.apk` (JDK 21 / Gradle 9.8 / AGP 9.4) publicado como artifact descargable.
* **Fase 6 (Rediseño Visual Moderno y Pestaña de Temas):**
  * Sistema de temas semánticos (`src/theme/themes.ts`, `src/theme/ThemeContext.tsx` y tokens CSS en `src/index.css` con `@theme inline` de Tailwind v4), persistencia en `localStorage` (`winpronex_theme`), bootstrap sin flash en `index.html` y actualización dinámica de `<meta name="theme-color">`.
  * 7 paletas modernas (`graphite-matte` por defecto, `neon-pink`, `obsidian-volt`, `midnight-cobalt`, `carbon-ember`, `nordic-frost` y `sand-terracotta`) accesibles desde la nueva pestaña **Temas / Themes** (`src/pages/ThemesPage.tsx`) en la navegación inferior de 4 pestañas.
  * Rediseño completo con tokens semánticos, `tabular-nums` en métricas numéricas, áreas táctiles cómodas y gráficos Recharts dinámicos por tema preservando objetividad estricta en `ProfilePage`.
