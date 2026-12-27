// Formas de los datos que se guardan y se exportan. No cambiar nombres:
// los planes guardados y los JSON ya exportados usan exactamente estos.

/** Fecha AAAA-MM-DD. */
export type Fecha = string
/** Hueco disponible: día, minuto de inicio y minuto de fin desde las 00:00. */
export type Hueco = [Fecha, number, number]

export interface Asignatura {
  name: string
  /** Fecha y hora del examen: AAAA-MM-DDTHH:MM */
  end: string
  /** Duración del examen en minutos. */
  duration?: number
  [otros: string]: any
}
export interface Tarea {
  id: number
  /** Índice de la asignatura. */
  s: number
  topic: string
  /** 1 estudio, 2 ejercicios, 4 repaso, 5 en adelante actividades propias. */
  type: number
  /** Minutos totales. */
  m: number
  [otros: string]: any
}
export interface Sesion {
  id: number
  d: Fecha
  a: number
  b: number
  m: number
  /** Minutos reales cuando no caben en la franja. */
  real?: number
}
export interface Plan {
  name: string
  start: Fecha
  subjects: Asignatura[]
  slots: Hueco[]
  tasks: Tarea[]
  log: Sesion[]
  /** Minutos mínimos seguidos por asignatura. */
  min: number
  activityMin: number
  goal: number
  /** Máximo de asignaturas por sesión. */
  max: number
  extra?: string[]
  [otros: string]: any
}
