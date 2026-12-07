const pool = require("../../../database/postgres")

const ROLES_TODAS = ["admin", "superadmin", "planeacion", "planeacion_estrategica", "estrategica"]
const ROLES_VALIDACION = ["admin", "superadmin", "planeacion", "planeacion_estrategica", "estrategica"]
const ROL_DEPENDENCIA = "dependencias"

// Roles usados por el CRUD (listar/crear/actualizar/eliminar) que consume el frontend actual
const ROLES_TODAS_DEPENDENCIAS = ["admin", "superadmin", "planeacion", "planeacion_estrategica", "estrategica"] // editan cualquier programa
const ROLES_DEPENDENCIA = [ROL_DEPENDENCIA]

async function sincronizarIdentificacionGeneral(client, programaId, userId) {
  const { rows } = await client.query(
    `SELECT id, nombre, clave_programatica, modalidad_programatica, dependency_id,
            unidad_responsable, area_ejecutora, ejercicio_fiscal, fecha_elaboracion,
            responsable_integracion, cargo, correo_institucional, telefono_institucional,
            instrumento_diseno, isd, estatus
       FROM programas_presupuestarios
      WHERE id = $1`,
    [programaId]
  )
  if (!rows[0]) return
  const p = rows[0]
  const isdVal = p.isd != null ? String(p.isd).slice(0, 10) : null
  await client.query(
    `INSERT INTO pp_identificacion_general (
       id, programa_id, nombre, clave_programatica, modalidad_programatica,
       dependency_id, unidad_responsable, area_ejecutora, ejercicio_fiscal, fecha_elaboracion,
       responsable_integracion, cargo, correo_institucional, telefono_institucional,
       instrumento_diseno, isd, estatus, created_by, updated_by, updated_at
     ) VALUES (
       $1, $1, $2, $3, $4,
       $5, $6, $7, $8, $9,
       $10, $11, $12, $13,
       $14, $15, $16, $17, $17, NOW()
     )
     ON CONFLICT (programa_id) DO UPDATE SET
       nombre = EXCLUDED.nombre,
       clave_programatica = EXCLUDED.clave_programatica,
       modalidad_programatica = EXCLUDED.modalidad_programatica,
       dependency_id = EXCLUDED.dependency_id,
       unidad_responsable = EXCLUDED.unidad_responsable,
       area_ejecutora = EXCLUDED.area_ejecutora,
       ejercicio_fiscal = EXCLUDED.ejercicio_fiscal,
       fecha_elaboracion = EXCLUDED.fecha_elaboracion,
       responsable_integracion = EXCLUDED.responsable_integracion,
       cargo = EXCLUDED.cargo,
       correo_institucional = EXCLUDED.correo_institucional,
       telefono_institucional = EXCLUDED.telefono_institucional,
       instrumento_diseno = EXCLUDED.instrumento_diseno,
       isd = EXCLUDED.isd,
       estatus = EXCLUDED.estatus,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      p.id, p.nombre, p.clave_programatica, p.modalidad_programatica,
      p.dependency_id, p.unidad_responsable, p.area_ejecutora, p.ejercicio_fiscal, p.fecha_elaboracion,
      p.responsable_integracion, p.cargo, p.correo_institucional, p.telefono_institucional,
      p.instrumento_diseno, isdVal, p.estatus, userId || null
    ]
  )
}

const CAMPOS_VINCULACION = [
  "planning_template_id", "strategy_id",
  "eje_rector", "eje_transversal", "politica_publica", "objetivo_estrategico",
  "estrategia", "linea_accion", "ods", "instrumento_pnd", "instrumento_ped",
  "programa_derivado", "objetivo_vinculado", "contribucion"
]

function extraerVinculacion(body) {
  const b = body || {}
  const out = {}
  for (const c of CAMPOS_VINCULACION) {
    if (c in b) out[c] = vacio(b[c])
  }
  if ("instrumento_nacional_planeacion" in b && !("instrumento_pnd" in out)) {
    out.instrumento_pnd = vacio(b.instrumento_nacional_planeacion)
  }
  if ("instrumento_estatal_planeacion" in b && !("instrumento_ped" in out)) {
    out.instrumento_ped = vacio(b.instrumento_estatal_planeacion)
  }
  return out
}

async function sincronizarVinculacionEstrategica(client, programaId, vincInput, userId) {
  if (!vincInput || Object.keys(vincInput).length === 0) return

  const prevRes = await client.query(
    `SELECT planning_template_id, strategy_id, eje_rector, eje_transversal, politica_publica,
            objetivo_estrategico, estrategia, linea_accion, ods, instrumento_pnd, instrumento_ped,
            programa_derivado, objetivo_vinculado, contribucion
       FROM pp_vinculacion_estrategica
      WHERE programa_id = $1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const merged = {}
  for (const c of CAMPOS_VINCULACION) {
    merged[c] = (c in vincInput) ? vincInput[c] : (prev[c] ?? null)
  }

  await client.query(
    `INSERT INTO pp_vinculacion_estrategica (
       programa_id, planning_template_id, strategy_id,
       eje_rector, eje_transversal, politica_publica, objetivo_estrategico,
       estrategia, linea_accion, ods, instrumento_pnd, instrumento_ped,
       programa_derivado, objetivo_vinculado, contribucion,
       created_by, updated_by, updated_at
     ) VALUES (
       $1, $2, $3,
       $4, $5, $6, $7,
       $8, $9, $10, $11, $12,
       $13, $14, $15,
       $16, $16, NOW()
     )
     ON CONFLICT (programa_id) DO UPDATE SET
       planning_template_id = EXCLUDED.planning_template_id,
       strategy_id = EXCLUDED.strategy_id,
       eje_rector = EXCLUDED.eje_rector,
       eje_transversal = EXCLUDED.eje_transversal,
       politica_publica = EXCLUDED.politica_publica,
       objetivo_estrategico = EXCLUDED.objetivo_estrategico,
       estrategia = EXCLUDED.estrategia,
       linea_accion = EXCLUDED.linea_accion,
       ods = EXCLUDED.ods,
       instrumento_pnd = EXCLUDED.instrumento_pnd,
       instrumento_ped = EXCLUDED.instrumento_ped,
       programa_derivado = EXCLUDED.programa_derivado,
       objetivo_vinculado = EXCLUDED.objetivo_vinculado,
       contribucion = EXCLUDED.contribucion,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      programaId, merged.planning_template_id, merged.strategy_id,
      merged.eje_rector, merged.eje_transversal, merged.politica_publica, merged.objetivo_estrategico,
      merged.estrategia, merged.linea_accion, merged.ods, merged.instrumento_pnd, merged.instrumento_ped,
      merged.programa_derivado, merged.objetivo_vinculado, merged.contribucion,
      userId || null
    ]
  )
}

const CAMPOS_PROBLEMA_PUBLICO = [
  "problema_publico_d", "poblacion_afectada", "ubicacion_territorial",
  "magnitud", "unidad_medida", "fuentes_informacion", "periodo",
  "antecedentes", "causas_preliminares", "efectos_preliminares", "problema_central", "objetivo_central", "justificacion"
]

function extraerProblemaPublico(body) {
  const b = body || {}
  const out = {}
  for (const c of CAMPOS_PROBLEMA_PUBLICO) {
    if (c in b) {
      out[c] = c === "magnitud" ? num(b[c]) : vacio(b[c])
    }
  }
  if ("problematica_publica" in b && !("problema_publico_d" in out)) out.problema_publico_d = vacio(b.problematica_publica)
  if ("poblacion_area_afectada" in b && !("poblacion_afectada" in out)) out.poblacion_afectada = vacio(b.poblacion_area_afectada)
  if ("magnitud_unidad_medida" in b && !("unidad_medida" in out)) out.unidad_medida = vacio(b.magnitud_unidad_medida)
  if ("fuente_informacion" in b && !("fuentes_informacion" in out)) out.fuentes_informacion = vacio(b.fuente_informacion)
  if ("anio_periodo_diagnostico" in b && !("periodo" in out)) {
    const p = vacio(b.anio_periodo_diagnostico)
    out.periodo = p == null ? null : String(p)
  }
  if ("justificacion_intervencion" in b && !("justificacion" in out)) out.justificacion = vacio(b.justificacion_intervencion)
  return out
}

async function sincronizarProblemaPublico(client, programaId, probInput, userId) {
  if (!probInput || Object.keys(probInput).length === 0) return

  const prevRes = await client.query(
    `SELECT problema_publico_d, poblacion_afectada, ubicacion_territorial,
            magnitud, unidad_medida, fuentes_informacion, periodo,
            antecedentes, causas_preliminares, efectos_preliminares, justificacion
       FROM pp_problema_publico
      WHERE programa_id = $1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const merged = {}
  for (const c of CAMPOS_PROBLEMA_PUBLICO) {
    merged[c] = (c in probInput) ? probInput[c] : (prev[c] ?? null)
  }
  if (Number.isNaN(merged.magnitud)) merged.magnitud = null

  await client.query(
    `INSERT INTO pp_problema_publico (
       programa_id, problema_publico_d, poblacion_afectada, ubicacion_territorial,
       magnitud, unidad_medida, fuentes_informacion, periodo,
       antecedentes, causas_preliminares, efectos_preliminares, justificacion,
       created_by, updated_by, updated_at
     ) VALUES (
       $1, $2, $3, $4,
       $5, $6, $7, $8,
       $9, $10, $11, $12,
       $13, $13, NOW()
     )
     ON CONFLICT (programa_id) DO UPDATE SET
       problema_publico_d = EXCLUDED.problema_publico_d,
       poblacion_afectada = EXCLUDED.poblacion_afectada,
       ubicacion_territorial = EXCLUDED.ubicacion_territorial,
       magnitud = EXCLUDED.magnitud,
       unidad_medida = EXCLUDED.unidad_medida,
       fuentes_informacion = EXCLUDED.fuentes_informacion,
       periodo = EXCLUDED.periodo,
       antecedentes = EXCLUDED.antecedentes,
       causas_preliminares = EXCLUDED.causas_preliminares,
       efectos_preliminares = EXCLUDED.efectos_preliminares,
       justificacion = EXCLUDED.justificacion,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      programaId, merged.problema_publico_d, merged.poblacion_afectada, merged.ubicacion_territorial,
      merged.magnitud, merged.unidad_medida, merged.fuentes_informacion, merged.periodo,
      merged.antecedentes, merged.causas_preliminares, merged.efectos_preliminares, merged.justificacion,
      userId || null
    ]
  )
}

function normalizarRamasArbol(arr, childKey, prefijo) {
  if (!Array.isArray(arr)) return null
  return arr.map((item, idx) => {
    const rawChildren = Array.isArray(item?.[childKey])
      ? item[childKey]
      : (Array.isArray(item?.indirectos) ? item.indirectos : (Array.isArray(item?.indirectas) ? item.indirectas : []))
    const hijos = rawChildren.map((sub, sIdx) => ({
      id: sub?.id || `${prefijo}${idx + 1}-${sIdx + 1}`,
      orden: sIdx + 1,
      descripcion: typeof sub === "string" ? String(sub).trim() : String(sub?.descripcion ?? "").trim()
    }))
    return {
      id: item?.id || `${prefijo}${idx + 1}`,
      orden: idx + 1,
      descripcion: typeof item === "string" ? String(item).trim() : String(item?.descripcion ?? "").trim(),
      [childKey]: hijos
    }
  })
}

function extraerArbolProblemas(body) {
  const b = body || {}
  const out = {}
  if ("problema_central" in b) out.problema_central = vacio(b.problema_central)
  if ("arbol_efectos" in b || "efectos" in b) {
    const src = "arbol_efectos" in b ? b.arbol_efectos : b.efectos
    if (Array.isArray(src)) out.efectos = normalizarRamasArbol(src, "indirectos", "e")
  }
  if ("arbol_causas" in b || "causas" in b) {
    const src = "arbol_causas" in b ? b.arbol_causas : b.causas
    if (Array.isArray(src)) out.causas = normalizarRamasArbol(src, "indirectas", "c")
  }
  return out
}

function validarArbolProblemas(arbol) {
  const errores = []
  if (!arbol) return errores
  if (Array.isArray(arbol.efectos)) {
    if (arbol.efectos.length > 5) errores.push("El Árbol de Problemas admite máximo 5 efectos directos.")
    arbol.efectos.forEach((ef, i) => {
      const ind = ef.indirectos || []
      if (ind.length > 2) errores.push(`El Efecto Directo ${i + 1} admite máximo 2 efectos indirectos.`)
    })
  }
  if (Array.isArray(arbol.causas)) {
    if (arbol.causas.length > 5) errores.push("El Árbol de Problemas admite máximo 5 causas directas.")
    arbol.causas.forEach((ca, i) => {
      const ind = ca.indirectas || []
      if (ind.length > 2) errores.push(`La Causa Directa ${i + 1} admite máximo 2 causas indirectas.`)
    })
  }
  return errores
}

async function sincronizarArbolProblemas(client, programaId, arbolInput, userId) {
  if (!arbolInput || Object.keys(arbolInput).length === 0) return

  const prevRes = await client.query(
    `SELECT problema_central, efectos, causas
       FROM pp_arbolproblemas
      WHERE programa_id = $1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const problemaCentral = ("problema_central" in arbolInput) ? arbolInput.problema_central : (prev.problema_central ?? null)
  const efectos = ("efectos" in arbolInput) ? arbolInput.efectos : (Array.isArray(prev.efectos) ? prev.efectos : [])
  const causas = ("causas" in arbolInput) ? arbolInput.causas : (Array.isArray(prev.causas) ? prev.causas : [])

  await client.query(
    `INSERT INTO pp_arbolproblemas (
       programa_id, problema_central, efectos, causas,
       created_by, updated_by, updated_at
     ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $5, NOW())
     ON CONFLICT (programa_id) DO UPDATE SET
       problema_central = EXCLUDED.problema_central,
       efectos = EXCLUDED.efectos,
       causas = EXCLUDED.causas,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [programaId, problemaCentral, JSON.stringify(efectos), JSON.stringify(causas), userId || null]
  )

  // Mantener sincronizados los arreglos planos de programas_presupuestarios para compatibilidad con la ficha
  const efDir = efectos.map((e) => e.descripcion).filter(Boolean)
  const efInd = efectos.flatMap((e) => (e.indirectos || []).map((x) => x.descripcion).filter(Boolean))
  const caDir = causas.map((c) => c.descripcion).filter(Boolean)
  const caInd = causas.flatMap((c) => (c.indirectas || []).map((x) => x.descripcion).filter(Boolean))

  await client.query(
    `UPDATE programas_presupuestarios
        SET problema_central = $1,
            efectos_directos = $2,
            efectos_indirectos = $3,
            causas_directas = $4,
            causas_indirectas = $5,
            updated_by = $6,
            updated_at = NOW()
      WHERE id = $7`,
    [problemaCentral, efDir, efInd, caDir, caInd, userId || null, programaId]
  )
}

function extraerArbolObjetivos(body) {
  const b = body || {}
  const out = {}
  if ("objetivo_central" in b) out.objetivo_central = vacio(b.objetivo_central)
  if ("arbol_fines" in b || "fines" in b) {
    const src = "arbol_fines" in b ? b.arbol_fines : b.fines
    if (Array.isArray(src)) out.fines = normalizarRamasArbol(src, "indirectos", "f")
  }
  if ("arbol_medios" in b || "medios" in b) {
    const src = "arbol_medios" in b ? b.arbol_medios : b.medios
    if (Array.isArray(src)) out.medios = normalizarRamasArbol(src, "indirectos", "m")
  }
  return out
}

function validarArbolObjetivos(arbolObj) {
  const errores = []
  if (!arbolObj) return errores
  if (Array.isArray(arbolObj.fines)) {
    if (arbolObj.fines.length > 5) errores.push("El Árbol de Objetivos admite máximo 5 fines directos.")
    arbolObj.fines.forEach((f, i) => {
      const ind = f.indirectos || []
      if (ind.length > 2) errores.push(`El Fin Directo ${i + 1} admite máximo 2 fines indirectos.`)
    })
  }
  if (Array.isArray(arbolObj.medios)) {
    if (arbolObj.medios.length > 5) errores.push("El Árbol de Objetivos admite máximo 5 medios directos.")
    arbolObj.medios.forEach((m, i) => {
      const ind = m.indirectos || []
      if (ind.length > 2) errores.push(`El Medio Directo ${i + 1} admite máximo 2 medios indirectos.`)
    })
  }
  return errores
}

async function sincronizarArbolObjetivos(client, programaId, objInput, userId) {
  if (!objInput || Object.keys(objInput).length === 0) return

  const prevRes = await client.query(
    `SELECT objetivo_central, fines, medios
       FROM pp_arbolobjetivos
      WHERE programa_id = $1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const objetivoCentral = ("objetivo_central" in objInput) ? objInput.objetivo_central : (prev.objetivo_central ?? null)
  const fines = ("fines" in objInput) ? objInput.fines : (Array.isArray(prev.fines) ? prev.fines : [])
  const medios = ("medios" in objInput) ? objInput.medios : (Array.isArray(prev.medios) ? prev.medios : [])

  await client.query(
    `INSERT INTO pp_arbolobjetivos (
       programa_id, objetivo_central, fines, medios,
       created_by, updated_by, updated_at
     ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $5, NOW())
     ON CONFLICT (programa_id) DO UPDATE SET
       objetivo_central = EXCLUDED.objetivo_central,
       fines = EXCLUDED.fines,
       medios = EXCLUDED.medios,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [programaId, objetivoCentral, JSON.stringify(fines), JSON.stringify(medios), userId || null]
  )

  // Mantener sincronizados los arreglos planos de programas_presupuestarios para compatibilidad con la ficha
  const finDir = fines.map((f) => f.descripcion).filter(Boolean)
  const finInd = fines.flatMap((f) => (f.indirectos || []).map((x) => x.descripcion).filter(Boolean))
  const medDir = medios.map((m) => m.descripcion).filter(Boolean)
  const medInd = medios.flatMap((m) => (m.indirectos || []).map((x) => x.descripcion).filter(Boolean))

  await client.query(
    `UPDATE programas_presupuestarios
        SET objetivo_central = $1,
            fines_directos = $2,
            fines_indirectos = $3,
            medios_directos = $4,
            medios_indirectos = $5,
            updated_by = $6,
            updated_at = NOW()
      WHERE id = $7`,
    [objetivoCentral, finDir, finInd, medDir, medInd, userId || null, programaId]
  )
}

function parseCalificacionAlternativa(v) {
  if (v === null || v === undefined || String(v).trim() === "") return null
  const s = String(v).trim()
  const match = s.match(/^(-?\d+)\s*(?:-.*)?$/)
  if (match) return Number(match[1])
  const n = Number(s)
  return Number.isNaN(n) ? NaN : n
}

function parseBoolSiNo(v) {
  if (typeof v === "boolean") return v
  const s = String(v ?? "").trim().toLowerCase()
  return s === "true" || s === "si" || s === "sí" || s === "1"
}

function extraerSeleccionAlternativas(body) {
  const b = body || {}
  const tieneAlgo =
    "seleccion_alternativas" in b ||
    "alternativas" in b ||
    "alternativa_selec" in b ||
    "alternativa_seleccionada" in b ||
    "justificacion_tecnica" in b
  if (!tieneAlgo) return {}

  const out = {}
  if ("seleccion_alternativas" in b || "alternativas" in b) {
    const src = "seleccion_alternativas" in b ? b.seleccion_alternativas : b.alternativas
    if (Array.isArray(src)) {
      out.items = src
        .map((r) => ({
          alternativa: vacio(r?.alternativa),
          tecnica: parseCalificacionAlternativa(r?.tecnica),
          financiera: parseCalificacionAlternativa(r?.financiera),
          operativa: parseCalificacionAlternativa(r?.operativa),
          juridica: parseCalificacionAlternativa(r?.juridica),
          social: parseCalificacionAlternativa(r?.social),
          seleccionada: parseBoolSiNo(r?.seleccionada),
        }))
        .filter(
          (r) =>
            r.alternativa !== null ||
            r.tecnica !== null ||
            r.financiera !== null ||
            r.operativa !== null ||
            r.juridica !== null ||
            r.social !== null ||
            r.seleccionada
        )
    }
  }
  if ("alternativa_selec" in b) {
    out.alternativa_selec = vacio(b.alternativa_selec)
  } else if ("alternativa_seleccionada" in b) {
    out.alternativa_selec = vacio(b.alternativa_seleccionada)
  }
  if ("justificacion_tecnica" in b) {
    out.justificacion_tecnica = vacio(b.justificacion_tecnica)
  }
  return out
}

function validarSeleccionAlternativas(selInput) {
  const errores = []
  if (!selInput || Object.keys(selInput).length === 0) return errores
  const criterios = ["tecnica", "financiera", "operativa", "juridica", "social"]
  const items = Array.isArray(selInput.items) ? selInput.items : []
  items.forEach((item, i) => {
    for (const c of criterios) {
      const val = item[c]
      if (val !== null && (!Number.isInteger(val) || val < 1 || val > 3)) {
        errores.push(`La calificación "${c}" en la alternativa ${i + 1} debe ser 1 (Baja), 2 (Media) o 3 (Alta).`)
      }
    }
  })
  return errores
}

async function sincronizarSeleccionAlternativas(client, programaId, selInput, userId) {
  if (!selInput || Object.keys(selInput).length === 0) return

  const prevRes = await client.query(
    `SELECT alternativa_selec, justificacion_tecnica
       FROM pp_seleccion_alternativas
      WHERE programa_id = $1
      ORDER BY seleccionada DESC, orden ASC
      LIMIT 1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const alternativaSelec =
    "alternativa_selec" in selInput ? selInput.alternativa_selec : (prev.alternativa_selec ?? null)
  const justificacionTecnica =
    "justificacion_tecnica" in selInput ? selInput.justificacion_tecnica : (prev.justificacion_tecnica ?? null)

  if ("items" in selInput) {
    const items = selInput.items || []
    await client.query("DELETE FROM pp_seleccion_alternativas WHERE programa_id = $1", [programaId])

    if (items.length === 0 && (alternativaSelec || justificacionTecnica)) {
      await client.query(
        `INSERT INTO pp_seleccion_alternativas (
           programa_id, orden, alternativa, tecnica, financiera, operativa, juridica, social,
           seleccionada, alternativa_selec, justificacion_tecnica, created_by, updated_by, updated_at
         ) VALUES ($1, 1, NULL, NULL, NULL, NULL, NULL, NULL, FALSE, $2, $3, $4, $4, NOW())`,
        [programaId, alternativaSelec, justificacionTecnica, userId || null]
      )
    } else {
      for (let i = 0; i < items.length; i++) {
        const r = items[i]
        await client.query(
          `INSERT INTO pp_seleccion_alternativas (
             programa_id, orden, alternativa, tecnica, financiera, operativa, juridica, social,
             seleccionada, alternativa_selec, justificacion_tecnica, created_by, updated_by, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12, NOW())`,
          [
            programaId,
            i + 1,
            r.alternativa,
            r.tecnica,
            r.financiera,
            r.operativa,
            r.juridica,
            r.social,
            Boolean(r.seleccionada),
            alternativaSelec,
            justificacionTecnica,
            userId || null,
          ]
        )
      }
    }

    // Mantener sincronizada la tabla legacy pp_alternativas (requiere alternativa NOT NULL)
    await client.query("DELETE FROM pp_alternativas WHERE programa_id = $1", [programaId])
    const itemsConTexto = items.filter((r) => r.alternativa)
    for (let i = 0; i < itemsConTexto.length; i++) {
      const r = itemsConTexto[i]
      await client.query(
        `INSERT INTO pp_alternativas (programa_id, orden, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [programaId, i + 1, r.alternativa, r.tecnica, r.financiera, r.operativa, r.juridica, r.social, Boolean(r.seleccionada)]
      )
    }
  } else {
    const upd = await client.query(
      `UPDATE pp_seleccion_alternativas
          SET alternativa_selec = $1,
              justificacion_tecnica = $2,
              updated_by = $3,
              updated_at = NOW()
        WHERE programa_id = $4`,
      [alternativaSelec, justificacionTecnica, userId || null, programaId]
    )
    if (upd.rowCount === 0 && (alternativaSelec || justificacionTecnica)) {
      await client.query(
        `INSERT INTO pp_seleccion_alternativas (
           programa_id, orden, alternativa, tecnica, financiera, operativa, juridica, social,
           seleccionada, alternativa_selec, justificacion_tecnica, created_by, updated_by, updated_at
         ) VALUES ($1, 1, NULL, NULL, NULL, NULL, NULL, NULL, FALSE, $2, $3, $4, $4, NOW())`,
        [programaId, alternativaSelec, justificacionTecnica, userId || null]
      )
    }
  }

  // Mantener sincronizados los campos resumen en programas_presupuestarios
  await client.query(
    `UPDATE programas_presupuestarios
        SET alternativa_seleccionada = $1,
            justificacion_tecnica = $2,
            updated_by = $3,
            updated_at = NOW()
      WHERE id = $4`,
    [alternativaSelec, justificacionTecnica, userId || null, programaId]
  )
}

function normalizarComponentesDiseno(arr) {
  if (!Array.isArray(arr)) return []
  return arr.map((comp, idx) => {
    const numComp = idx + 1
    const rawActs = Array.isArray(comp?.actividades) ? comp.actividades : []
    const actividades = rawActs.map((act, aIdx) => ({
      id: act?.id || `act_${numComp}_${aIdx + 1}`,
      numero: aIdx + 1,
      nomenclatura: `Actividad ${numComp}.${aIdx + 1}`,
      cip_id: vacio(act?.cip_id),
      folio_cip: vacio(act?.folio_cip),
      descripcion: typeof act === "string" ? String(act).trim() : String(act?.descripcion ?? "").trim(),
    }))
    return {
      id: comp?.id || `comp_${numComp}`,
      numero: numComp,
      nomenclatura: `Componente ${numComp}`,
      alternativa_id: vacio(comp?.alternativa_id),
      alternativa_orden: comp?.alternativa_orden ? Number(comp.alternativa_orden) : null,
      cip_id: vacio(comp?.cip_id),
      folio_cip: vacio(comp?.folio_cip),
      nombre: vacio(comp?.nombre) || "",
      actividades,
    }
  })
}

function normalizarBienesDiseno(arr) {
  if (!Array.isArray(arr)) return []
  return arr.map((item, idx) => ({
    id: item?.id || `bs_${idx + 1}`,
    numero: idx + 1,
    componente_numero: item?.componente_numero ? Number(item.componente_numero) : null,
    componente_nomenclatura: vacio(item?.componente_nomenclatura),
    bien_servicio: vacio(item?.bien_servicio) || "",
    tipo: vacio(item?.tipo) ? String(item.tipo).trim().slice(0, 50) : null,
    descripcion: vacio(item?.descripcion),
    poblacion_receptora: vacio(item?.poblacion_receptora),
    evidencia: vacio(item?.evidencia),
  }))
}

function parseCoord(v) {
  if (v === null || v === undefined || String(v).trim() === "") return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n * 1000000) / 1000000 : NaN
}

function extraerDisenoPrograma(body) {
  const b = body || {}
  const keys = [
    "fin", "proposito", "diseno_componentes", "componentes",
    "poblacion_ref", "poblacion_potencial", "poblacion_objetivo",
    "poblacion_atendida", "beneficiarios", "area_enfoque", "caracterizacion",
    "territorial", "poblacional", "temporal", "operativa",
    "referencia_geografica", "ref_geo_lat", "ref_geo_lng",
    "diseno_bienes_servicios",
  ]
  if (!keys.some((k) => k in b)) return {}

  const out = {}
  const textoKeys = [
    "fin", "proposito",
    "poblacion_ref", "poblacion_potencial", "poblacion_objetivo",
    "poblacion_atendida", "beneficiarios", "area_enfoque", "caracterizacion",
    "territorial", "poblacional", "temporal", "operativa", "referencia_geografica",
  ]
  for (const k of textoKeys) {
    if (k in b) out[k] = vacio(b[k])
  }
  if ("ref_geo_lat" in b) out.ref_geo_lat = parseCoord(b.ref_geo_lat)
  if ("ref_geo_lng" in b) out.ref_geo_lng = parseCoord(b.ref_geo_lng)
  if ("diseno_componentes" in b || "componentes" in b) {
    const src = "diseno_componentes" in b ? b.diseno_componentes : b.componentes
    if (Array.isArray(src)) out.componentes = normalizarComponentesDiseno(src)
  }
  if ("diseno_bienes_servicios" in b) {
    if (Array.isArray(b.diseno_bienes_servicios)) {
      out.bienes_servicios = normalizarBienesDiseno(b.diseno_bienes_servicios)
    }
  }
  return out
}

function validarDisenoPrograma(disenoInput) {
  const errores = []
  if (!disenoInput || Object.keys(disenoInput).length === 0) return errores
  if ("ref_geo_lat" in disenoInput && disenoInput.ref_geo_lat !== null) {
    if (Number.isNaN(disenoInput.ref_geo_lat) || disenoInput.ref_geo_lat < -90 || disenoInput.ref_geo_lat > 90) {
      errores.push("La latitud de referencia geográfica debe estar entre -90 y 90.")
    }
  }
  if ("ref_geo_lng" in disenoInput && disenoInput.ref_geo_lng !== null) {
    if (Number.isNaN(disenoInput.ref_geo_lng) || disenoInput.ref_geo_lng < -180 || disenoInput.ref_geo_lng > 180) {
      errores.push("La longitud de referencia geográfica debe estar entre -180 y 180.")
    }
  }
  if (Array.isArray(disenoInput.bienes_servicios)) {
    disenoInput.bienes_servicios.forEach((bs, i) => {
      if (bs.tipo && String(bs.tipo).length > 50) {
        errores.push(`El tipo del bien/servicio #${i + 1} no puede exceder 50 caracteres.`)
      }
    })
  }
  return errores
}

async function sincronizarDisenoPrograma(client, programaId, disenoInput, userId) {
  if (!disenoInput || Object.keys(disenoInput).length === 0) return

  const prevRes = await client.query(
    `SELECT fin, proposito, componentes,
            poblacion_ref, poblacion_potencial, poblacion_objetivo, poblacion_atendida,
            beneficiarios, area_enfoque, caracterizacion,
            territorial, poblacional, temporal, operativa,
            referencia_geografica, ref_geo_lat, ref_geo_lng,
            bienes_servicios
       FROM pp_diseno_programa
      WHERE programa_id = $1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const pick = (k, def = null) => (k in disenoInput ? disenoInput[k] : (prev[k] ?? def))

  const fin = pick("fin")
  const proposito = pick("proposito")
  const componentes = "componentes" in disenoInput ? disenoInput.componentes : (Array.isArray(prev.componentes) ? prev.componentes : [])
  const poblacion_ref = pick("poblacion_ref")
  const poblacion_potencial = pick("poblacion_potencial")
  const poblacion_objetivo = pick("poblacion_objetivo")
  const poblacion_atendida = pick("poblacion_atendida")
  const beneficiarios = pick("beneficiarios")
  const area_enfoque = pick("area_enfoque")
  const caracterizacion = pick("caracterizacion")
  const territorial = pick("territorial")
  const poblacional = pick("poblacional")
  const temporal = pick("temporal")
  const operativa = pick("operativa")
  const referencia_geografica = pick("referencia_geografica")
  const ref_geo_lat = pick("ref_geo_lat")
  const ref_geo_lng = pick("ref_geo_lng")
  const bienes_servicios =
    "bienes_servicios" in disenoInput ? disenoInput.bienes_servicios : (Array.isArray(prev.bienes_servicios) ? prev.bienes_servicios : [])

  await client.query(
    `INSERT INTO pp_diseno_programa (
       programa_id, fin, proposito, componentes,
       poblacion_ref, poblacion_potencial, poblacion_objetivo, poblacion_atendida,
       beneficiarios, area_enfoque, caracterizacion,
       territorial, poblacional, temporal, operativa,
       referencia_geografica, ref_geo_lat, ref_geo_lng,
       bienes_servicios, created_by, updated_by, updated_at
     ) VALUES (
       $1, $2, $3, $4::jsonb,
       $5, $6, $7, $8,
       $9, $10, $11,
       $12, $13, $14, $15,
       $16, $17, $18,
       $19::jsonb, $20, $20, NOW()
     )
     ON CONFLICT (programa_id) DO UPDATE SET
       fin = EXCLUDED.fin,
       proposito = EXCLUDED.proposito,
       componentes = EXCLUDED.componentes,
       poblacion_ref = EXCLUDED.poblacion_ref,
       poblacion_potencial = EXCLUDED.poblacion_potencial,
       poblacion_objetivo = EXCLUDED.poblacion_objetivo,
       poblacion_atendida = EXCLUDED.poblacion_atendida,
       beneficiarios = EXCLUDED.beneficiarios,
       area_enfoque = EXCLUDED.area_enfoque,
       caracterizacion = EXCLUDED.caracterizacion,
       territorial = EXCLUDED.territorial,
       poblacional = EXCLUDED.poblacional,
       temporal = EXCLUDED.temporal,
       operativa = EXCLUDED.operativa,
       referencia_geografica = EXCLUDED.referencia_geografica,
       ref_geo_lat = EXCLUDED.ref_geo_lat,
       ref_geo_lng = EXCLUDED.ref_geo_lng,
       bienes_servicios = EXCLUDED.bienes_servicios,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      programaId, fin, proposito, JSON.stringify(componentes),
      poblacion_ref, poblacion_potencial, poblacion_objetivo, poblacion_atendida,
      beneficiarios, area_enfoque, caracterizacion,
      territorial, poblacional, temporal, operativa,
      referencia_geografica, ref_geo_lat, ref_geo_lng,
      JSON.stringify(bienes_servicios), userId || null,
    ]
  )

  // Mantener sincronizadas las columnas equivalentes en programas_presupuestarios
  await client.query(
    `UPDATE programas_presupuestarios
        SET poblacion_referencia = $1,
            poblacion_potencial = $2,
            poblacion_objetivo = $3,
            poblacion_atendida_estimada = $4,
            beneficiarios = $5,
            area_enfoque = $6,
            caracterizacion_poblacion = $7,
            cobertura_territorial = $8,
            cobertura_poblacional = $9,
            cobertura_temporal = $10,
            cobertura_operativa = $11,
            referencia_geografica = $12,
            updated_by = $13,
            updated_at = NOW()
      WHERE id = $14`,
    [
      poblacion_ref, poblacion_potencial, poblacion_objetivo, poblacion_atendida,
      beneficiarios, area_enfoque, caracterizacion,
      territorial, poblacional, temporal, operativa, referencia_geografica,
      userId || null, programaId,
    ]
  )

  // Sincronizar bienes y servicios con texto a pp_bienes_servicios para compatibilidad con la ficha
  if ("bienes_servicios" in disenoInput) {
    await client.query("DELETE FROM pp_bienes_servicios WHERE programa_id = $1", [programaId])
    const validos = bienes_servicios.filter((r) => r.bien_servicio && String(r.bien_servicio).trim() !== "")
    for (let i = 0; i < validos.length; i++) {
      const r = validos[i]
      await client.query(
        `INSERT INTO pp_bienes_servicios (programa_id, numero, bien_servicio, tipo, descripcion, poblacion_receptora, evidencia)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [programaId, i + 1, r.bien_servicio, r.tipo, r.descripcion, r.poblacion_receptora, r.evidencia]
      )
    }
  }
}

const CAPITULOS_VALIDOS = ["1000", "2000", "3000", "4000", "5000", "6000", "7000", "8000", "9000"]

function extraerIntegracionPre(body) {
  const b = body || {}
  const keys = [
    "capitulos_gasto", "capitulos_gasto_pre", "presupuesto_total",
    "fuente_financiamiento", "tipo_gasto",
    "calendarizacion_pre", "calendarizacion",
    "necesidades_cortoplazo", "necesidades_largoplazo",
  ]
  if (!keys.some((k) => k in b)) return {}

  const out = {}
  if ("capitulos_gasto_pre" in b || "capitulos_gasto" in b) {
    const raw = "capitulos_gasto_pre" in b ? b.capitulos_gasto_pre : b.capitulos_gasto
    const str = Array.isArray(raw) ? vacio(raw[0]) : vacio(raw)
    out.capitulos_gasto = str ? String(str).trim() : null
  }
  if ("presupuesto_total" in b) {
    const n = num(b.presupuesto_total)
    out.presupuesto_total = n == null ? 0 : n
  }
  if ("fuente_financiamiento" in b) out.fuente_financiamiento = vacio(b.fuente_financiamiento)
  if ("tipo_gasto" in b) out.tipo_gasto = vacio(b.tipo_gasto)
  if ("calendarizacion_pre" in b) {
    out.calendarizacion = b.calendarizacion_pre && typeof b.calendarizacion_pre === "object" && !Array.isArray(b.calendarizacion_pre)
      ? b.calendarizacion_pre
      : {}
  } else if ("calendarizacion" in b && b.calendarizacion && typeof b.calendarizacion === "object" && !Array.isArray(b.calendarizacion)) {
    out.calendarizacion = b.calendarizacion
  }
  if ("necesidades_cortoplazo" in b) out.necesidades_cortoplazo = vacio(b.necesidades_cortoplazo)
  if ("necesidades_largoplazo" in b) out.necesidades_largoplazo = vacio(b.necesidades_largoplazo)
  return out
}

function validarIntegracionPre(intInput) {
  const errores = []
  if (!intInput || Object.keys(intInput).length === 0) return errores
  if (intInput.capitulos_gasto && !CAPITULOS_VALIDOS.includes(intInput.capitulos_gasto)) {
    errores.push("El capítulo de gasto debe estar entre 1000 y 9000.")
  }
  if ("presupuesto_total" in intInput && intInput.presupuesto_total !== null) {
    if (Number.isNaN(intInput.presupuesto_total) || intInput.presupuesto_total < 0) {
      errores.push("El presupuesto total debe ser un monto válido mayor o igual a cero.")
    }
  }
  return errores
}

async function sincronizarIntegracionPre(client, programaId, intInput, userId) {
  if (!intInput || Object.keys(intInput).length === 0) return

  const prevRes = await client.query(
    `SELECT capitulos_gasto, presupuesto_total, fuente_financiamiento, tipo_gasto,
            calendarizacion, necesidades_cortoplazo, necesidades_largoplazo
       FROM pp_integracion_pre
      WHERE programa_id = $1`,
    [programaId]
  )
  const prev = prevRes.rows[0] || {}
  const pick = (k, def = null) => (k in intInput ? intInput[k] : (prev[k] ?? def))

  const capitulos_gasto = pick("capitulos_gasto")
  const presupuesto_total = Math.round((Number(pick("presupuesto_total", 0)) || 0) * 100) / 100
  const fuente_financiamiento = pick("fuente_financiamiento")
  const tipo_gasto = pick("tipo_gasto")
  const calendarizacion = "calendarizacion" in intInput
    ? intInput.calendarizacion
    : (prev.calendarizacion && typeof prev.calendarizacion === "object" ? prev.calendarizacion : {})
  const necesidades_cortoplazo = pick("necesidades_cortoplazo")
  const necesidades_largoplazo = pick("necesidades_largoplazo")

  await client.query(
    `INSERT INTO pp_integracion_pre (
       programa_id, capitulos_gasto, presupuesto_total, fuente_financiamiento, tipo_gasto,
       calendarizacion, necesidades_cortoplazo, necesidades_largoplazo,
       created_by, updated_by, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $9, NOW())
     ON CONFLICT (programa_id) DO UPDATE SET
       capitulos_gasto = EXCLUDED.capitulos_gasto,
       presupuesto_total = EXCLUDED.presupuesto_total,
       fuente_financiamiento = EXCLUDED.fuente_financiamiento,
       tipo_gasto = EXCLUDED.tipo_gasto,
       calendarizacion = EXCLUDED.calendarizacion,
       necesidades_cortoplazo = EXCLUDED.necesidades_cortoplazo,
       necesidades_largoplazo = EXCLUDED.necesidades_largoplazo,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      programaId, capitulos_gasto, presupuesto_total, fuente_financiamiento, tipo_gasto,
      JSON.stringify(calendarizacion || {}), necesidades_cortoplazo, necesidades_largoplazo,
      userId || null,
    ]
  )

  // Mantener sincronizadas las columnas equivalentes en programas_presupuestarios
  const capArr = capitulos_gasto ? [capitulos_gasto] : []
  const fuentesArr = fuente_financiamiento ? [fuente_financiamiento] : []
  const calResumen = calendarizacion?.totales_mensuales
    ? `Cap. ${capitulos_gasto || "-"} · Total calendarizado: $${Number(calendarizacion.totales_mensuales.total || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : null

  await client.query(
    `UPDATE programas_presupuestarios
        SET presupuesto_total = $1,
            capitulos_gasto = $2,
            fuentes_financiamiento = $3,
            tipo_gasto = $4,
            calendarizacion = COALESCE($5, calendarizacion),
            necesidades_gasto_corto_plazo = $6,
            necesidades_gasto_mediano_plazo = $7,
            updated_by = $8,
            updated_at = NOW()
      WHERE id = $9`,
    [
      presupuesto_total, capArr, fuentesArr, tipo_gasto, calResumen,
      necesidades_cortoplazo, necesidades_largoplazo, userId || null, programaId,
    ]
  )
}

async function contextoUsuario(req) {
  const id = req.user?.id || req.user?.userId || req.user?.sub
  if (!id) return null
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.dependency_id, u.dependency_position, r.name AS rol
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`, [id])
  return rows[0] || null
}
const veTodo = (u) => u.rol !== ROL_DEPENDENCIA
const esMisma = (u, dep) => !!u.dependency_id && u.dependency_id === dep


const TEXTO = [
  "nombre", "clave_programatica", "modalidad_programatica", "unidad_responsable", "area_ejecutora",
  "unidades_responsables_participantes", "instrumento_diseno", "isd",
  "responsable_integracion", "cargo", "correo_institucional", "telefono_institucional",
  "eje_rector", "eje_transversal", "politica_publica", "objetivo_estrategico", "estrategia", "linea_accion", "ods",
  "instrumento_nacional_planeacion", "instrumento_estatal_planeacion",
  "instrumento_nacional_planeacion", "instrumento_estatal_planeacion",
  "objetivo_institucional", "resultado_esperado", "contribucion_programa",
  "problematica_publica", "poblacion_area_afectada", "ubicacion_territorial", "magnitud_unidad_medida",
  "diagnostico_general", "justificacion_intervencion", "antecedentes", "causas_preliminares", "efectos_preliminares",
  "problema_central", "objetivo_central",
  "alternativa_seleccionada", "justificacion_tecnica",
  "objetivo_general", "poblacion_referencia", "poblacion_potencial", "poblacion_objetivo", "poblacion_atendida_estimada",
  "beneficiarios", "area_enfoque", "caracterizacion_poblacion", "metodo_cuantificacion", "fuente_informacion",
  "cobertura_territorial", "cobertura_poblacional", "cobertura_temporal", "cobertura_operativa", "referencia_geografica",
  "municipio", "localidades_beneficiadas", "colonias_beneficiadas", "cobertura_urbana", "cobertura_rural",
  "supuesto_estrategico", "supuesto_operativo", "supuesto_financiero", "supuesto_externo",
  "tipo_gasto", "calendarizacion", "necesidades_gasto_corto_plazo", "necesidades_gasto_mediano_plazo",
]
const ARREGLOS = [
  "fuentes_diagnostico",
  "efectos_indirectos", "efectos_directos", "causas_directas", "causas_indirectas",
  "fines_indirectos", "fines_directos", "medios_directos", "medios_indirectos",
  "capitulos_gasto", "fuentes_financiamiento",
]
const NUMEROS = ["magnitud", "presupuesto_total", "anio_periodo_diagnostico"]
const BOOL = ["usa_mir", "usa_fime", "usa_fiseg"]
const OTROS = ["strategy_id", "ejercicio_fiscal", "fecha_elaboracion", "planning_template_id"]
const VINCULADOS = ["eje_rector", "politica_publica", "objetivo_estrategico", "estrategia", "linea_accion", "ods", "strategy_id"]

const TIPO_GASTO = ["Corriente", "Inversión", "Mixto"]
const NIVELES = ["fin", "proposito", "componente", "actividad"]
const RESULTADOS = ["Procedente", "Procedente con observaciones", "No procedente"]
const RESULTADO_A_ESTATUS = { "Procedente": "validado", "Procedente con observaciones": "en_revision", "No procedente": "rechazado" }
const RESPONSABILIDADES = ["Elaboró", "Revisó", "Validó"]

const vacio = (v) => {
  if (v === undefined) return undefined
  if (v === null) return null
  if (typeof v === "string") { const t = v.trim(); return t === "" ? null : t }
  return v
}
const lista = (v) => (Array.isArray(v) ? v : String(v ?? "").split("\n"))
  .map((x) => String(x ?? "").trim()).filter(Boolean)
const num = (v) => {
  const x = vacio(v)
  if (x === undefined || x === null) return x
  const n = Number(String(x).replace(/[$,\s]/g, ""))
  return Number.isFinite(n) ? n : NaN
}
const califica = (v) => { const n = vacio(v); return n == null ? null : Number(n) }
const bool = (v) => v === true || v === "true" || v === 1 || v === "1"

function extraerCampos(b) {
  const o = {}
  for (const c of TEXTO) if (c in b) o[c] = vacio(b[c])
  for (const c of ARREGLOS) if (c in b) o[c] = lista(b[c])
  for (const c of NUMEROS) if (c in b) o[c] = num(b[c])
  for (const c of BOOL) if (c in b) o[c] = bool(b[c])
  for (const c of OTROS) if (c in b) o[c] = vacio(b[c])
  if ("instrumento_diseño" in b && !("instrumento_diseno" in o)) {
    o.instrumento_diseno = vacio(b["instrumento_diseño"])
  }
  if ("ISD" in b && !("isd" in o)) {
    o.isd = vacio(b.ISD)
  }
  return o
}


function extraerHijos(b) {
  const h = {}
  const arr = (x) => (Array.isArray(x) ? x : null)

  if (arr(b.programas_derivados)) {
    h.programas_derivados = b.programas_derivados
      .map((r) => ({ programa: vacio(r.programa), objetivo_vinculado: vacio(r.objetivo_vinculado), contribucion: vacio(r.contribucion) }))
      .filter((r) => r.programa)
  }
  if (arr(b.objetivos_especificos)) {
    h.objetivos_especificos = b.objetivos_especificos
      .map((r) => (typeof r === "string" ? vacio(r) : vacio(r?.objetivo))).filter(Boolean)
  }
  if (arr(b.bienes_servicios)) {
    h.bienes_servicios = b.bienes_servicios
      .map((r) => ({ bien_servicio: vacio(r.bien_servicio), tipo: vacio(r.tipo), descripcion: vacio(r.descripcion),
        poblacion_receptora: vacio(r.poblacion_receptora), unidad_medida: vacio(r.unidad_medida), evidencia: vacio(r.evidencia) }))
      .filter((r) => r.bien_servicio)
  }
  if (arr(b.alternativas)) {
    h.alternativas = b.alternativas
      .map((r) => ({ alternativa: vacio(r.alternativa), tecnica: califica(r.tecnica), financiera: califica(r.financiera),
        operativa: califica(r.operativa), juridica: califica(r.juridica), social: califica(r.social), seleccionada: bool(r.seleccionada) }))
      .filter((r) => r.alternativa)
  }
  if (arr(b.indicadores_registro)) {
    h.indicadores_registro = b.indicadores_registro
      .map((r) => ({
        nombre_indicador: vacio(r.nombre_indicador), nivel_vinculado: vacio(r.nivel_vinculado),
        unidad_responsable: vacio(r.unidad_responsable), definicion: vacio(r.definicion), tipo: vacio(r.tipo),
        dimension: vacio(r.dimension), metodo_calculo: vacio(r.metodo_calculo), variables: vacio(r.variables),
        unidad_medida: vacio(r.unidad_medida), frecuencia: vacio(r.frecuencia), sentido: vacio(r.sentido),
        linea_base: vacio(r.linea_base == null ? r.linea_base : String(r.linea_base)),
        meta: vacio(r.meta == null ? r.meta : String(r.meta)),
        semaforizacion: vacio(r.semaforizacion), medios_verificacion: vacio(r.medios_verificacion),
        cremaa_claro: bool(r.cremaa_claro), cremaa_relevante: bool(r.cremaa_relevante), cremaa_economico: bool(r.cremaa_economico),
        cremaa_monitoreable: bool(r.cremaa_monitoreable), cremaa_adecuado: bool(r.cremaa_adecuado),
        cremaa_aportacion_marginal: bool(r.cremaa_aportacion_marginal), observaciones_cremaa: vacio(r.observaciones_cremaa),
      })).filter((r) => r.nombre_indicador)
  }
  if (arr(b.mir)) {
    h.mir = b.mir
      .map((r) => ({
        nivel: vacio(r.nivel), clave: vacio(r.clave == null ? r.clave : String(r.clave)),
        resumen_narrativo: vacio(r.resumen_narrativo),
        indicador_numeros: (Array.isArray(r.indicador_numeros) ? r.indicador_numeros : []).map(Number).filter(Number.isInteger),
        medios_verificacion: vacio(r.medios_verificacion), supuestos: vacio(r.supuestos),
      })).filter((r) => r.resumen_narrativo)
  }
  if (arr(b.metas_resultados)) {
    h.metas_resultados = b.metas_resultados
      .map((r) => ({ indicador_numero: Number(r.indicador_numero), periodo: vacio(r.periodo), meta: vacio(r.meta == null ? r.meta : String(r.meta)),
        resultado: vacio(r.resultado) || "Pendiente", cumplimiento: vacio(r.cumplimiento) || "Pendiente",
        estatus: vacio(r.estatus) || "Programado", observaciones: vacio(r.observaciones) }))
      .filter((r) => Number.isInteger(r.indicador_numero))
  }
  if (arr(b.acciones_mejora)) {
    h.acciones_mejora = b.acciones_mejora
      .map((r) => ({ accion: vacio(r.accion), unidad_responsable: vacio(r.unidad_responsable), fecha_inicio: vacio(r.fecha_inicio),
        fecha_conclusion: vacio(r.fecha_conclusion), resultado_esperado: vacio(r.resultado_esperado),
        seguimiento: vacio(r.seguimiento), estatus: vacio(r.estatus) || "Programada" }))
      .filter((r) => r.accion)
  }
  return h
}

function validar(campos, h) {
  const e = []
  if ("nombre" in campos && !campos.nombre) e.push("El nombre no puede quedar vacío.")
  for (const c of NUMEROS) if (campos[c] !== undefined && campos[c] !== null && Number.isNaN(campos[c])) e.push(`El campo ${c} debe ser numérico.`)
  if (campos.presupuesto_total != null && campos.presupuesto_total < 0) e.push("El presupuesto total no puede ser negativo.")
  if (campos.magnitud != null && campos.magnitud < 0) e.push("La magnitud no puede ser negativa.")
  if (campos.anio_periodo_diagnostico != null && (!Number.isInteger(campos.anio_periodo_diagnostico) || campos.anio_periodo_diagnostico < 2000 || campos.anio_periodo_diagnostico > 2100)) e.push("Año o periodo del diagnóstico inválido.")
  if (campos.tipo_gasto && !TIPO_GASTO.includes(campos.tipo_gasto)) e.push(`Tipo de gasto inválido. Usa: ${TIPO_GASTO.join(", ")}.`)
  if (campos.correo_institucional && !/^\S+@\S+\.\S+$/.test(campos.correo_institucional)) e.push("El correo institucional no tiene formato válido.")
  if (campos.isd && String(campos.isd).length > 10) e.push("El campo ISD no puede exceder los 10 caracteres.")

  if (h.objetivos_especificos?.length > 5) e.push("Máximo 5 objetivos específicos.")
  if (h.bienes_servicios?.length > 5) e.push("Máximo 5 bienes o servicios.")
  for (const b of h.bienes_servicios || []) if (b.tipo && !["Bien", "Servicio"].includes(b.tipo)) e.push(`Tipo inválido en "${b.bien_servicio}". Usa Bien o Servicio.`)

  if (h.alternativas) {
    for (const a of h.alternativas) for (const k of ["tecnica", "financiera", "operativa", "juridica", "social"]) {
      if (a[k] != null && ![1, 2, 3].includes(a[k])) e.push(`La calificación ${k} de "${a.alternativa}" debe ser 1 (Baja), 2 (Media) o 3 (Alta).`)
    }
  }
  if (h.indicadores_registro) {
    for (const i of h.indicadores_registro) {
      if (i.tipo && !["Estratégico", "Gestión"].includes(i.tipo)) e.push(`Tipo inválido en indicador "${i.nombre_indicador}". Usa Estratégico o Gestión.`)
      if (i.dimension && !["Eficacia", "Eficiencia", "Calidad", "Economía"].includes(i.dimension)) e.push(`Dimensión inválida en indicador "${i.nombre_indicador}".`)
    }
  }
  if (h.mir) {
    const vistos = new Set()
    for (const r of h.mir) {
      if (!NIVELES.includes(r.nivel)) { e.push(`Nivel MIR inválido: "${r.nivel}".`); continue }
      if (r.nivel === "fin" || r.nivel === "proposito") r.clave = null
      else if (r.nivel === "componente" && !/^\d+$/.test(r.clave || "")) e.push(`El componente "${r.resumen_narrativo.slice(0, 30)}" necesita clave numérica (1, 2, 3…).`)
      else if (r.nivel === "actividad" && !/^\d+\.\d+$/.test(r.clave || "")) e.push(`La actividad "${r.resumen_narrativo.slice(0, 30)}" necesita clave tipo 1.1, 1.2…`)
      const k = `${r.nivel}|${r.clave || ""}`
      if (vistos.has(k)) e.push(`MIR duplicada: ${r.nivel} ${r.clave || ""}.`)
      vistos.add(k)
    }
    if (h.mir.filter((r) => r.nivel === "fin").length > 1) e.push("La MIR solo puede tener un Fin.")
    if (h.mir.filter((r) => r.nivel === "proposito").length > 1) e.push("La MIR solo puede tener un Propósito.")
    for (const r of h.mir) if (r.nivel === "actividad" && r.clave && !h.mir.some((c) => c.nivel === "componente" && c.clave === r.clave.split(".")[0])) {
      e.push(`La actividad ${r.clave} no tiene su componente ${r.clave.split(".")[0]}.`)
    }
  }
  for (const a of h.acciones_mejora || []) {
    if (a.fecha_inicio && a.fecha_conclusion && a.fecha_conclusion < a.fecha_inicio) e.push(`La acción "${a.accion.slice(0, 30)}" termina antes de iniciar.`)
  }
  return e
}

async function guardarHijos(client, id, h) {
  const reemplazar = async (tabla) => client.query(`DELETE FROM ${tabla} WHERE programa_id = $1`, [id])

  if (h.programas_derivados) {
    await reemplazar("pp_programas_derivados")
    for (let i = 0; i < h.programas_derivados.length; i++) {
      const r = h.programas_derivados[i]
      await client.query(`INSERT INTO pp_programas_derivados (programa_id, orden, programa, objetivo_vinculado, contribucion) VALUES ($1,$2,$3,$4,$5)`,
        [id, i + 1, r.programa, r.objetivo_vinculado, r.contribucion])
    }
  }
  if (h.objetivos_especificos) {
    await reemplazar("pp_objetivos_especificos")
    for (let i = 0; i < h.objetivos_especificos.length; i++)
      await client.query(`INSERT INTO pp_objetivos_especificos (programa_id, numero, objetivo) VALUES ($1,$2,$3)`, [id, i + 1, h.objetivos_especificos[i]])
  }
  if (h.bienes_servicios) {
    await reemplazar("pp_bienes_servicios")
    for (let i = 0; i < h.bienes_servicios.length; i++) {
      const r = h.bienes_servicios[i]
      await client.query(`INSERT INTO pp_bienes_servicios (programa_id, numero, bien_servicio, tipo, descripcion, poblacion_receptora, unidad_medida, evidencia)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, i + 1, r.bien_servicio, r.tipo, r.descripcion, r.poblacion_receptora, r.unidad_medida, r.evidencia])
    }
  }
  if (h.alternativas) {
    await reemplazar("pp_alternativas")
    for (let i = 0; i < h.alternativas.length; i++) {
      const r = h.alternativas[i]
      await client.query(`INSERT INTO pp_alternativas (programa_id, orden, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, i + 1, r.alternativa, r.tecnica, r.financiera, r.operativa, r.juridica, r.social, r.seleccionada])
    }
  }
  if (h.indicadores_registro) {
    await reemplazar("pp_indicadores_registro")
    for (let i = 0; i < h.indicadores_registro.length; i++) {
      const r = h.indicadores_registro[i]
      await client.query(`INSERT INTO pp_indicadores_registro
        (programa_id, numero, nombre_indicador, nivel_vinculado, unidad_responsable, definicion, tipo, dimension, metodo_calculo, variables,
         unidad_medida, frecuencia, sentido, linea_base, meta, semaforizacion, medios_verificacion,
         cremaa_claro, cremaa_relevante, cremaa_economico, cremaa_monitoreable, cremaa_adecuado, cremaa_aportacion_marginal, observaciones_cremaa)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
        [id, i + 1, r.nombre_indicador, r.nivel_vinculado, r.unidad_responsable, r.definicion, r.tipo, r.dimension, r.metodo_calculo, r.variables,
         r.unidad_medida, r.frecuencia, r.sentido, r.linea_base, r.meta, r.semaforizacion, r.medios_verificacion,
         r.cremaa_claro, r.cremaa_relevante, r.cremaa_economico, r.cremaa_monitoreable, r.cremaa_adecuado, r.cremaa_aportacion_marginal, r.observaciones_cremaa])
    }
  }
  if (h.mir) {
    await reemplazar("pp_mir_filas")
    for (let i = 0; i < h.mir.length; i++) {
      const r = h.mir[i]
      await client.query(`INSERT INTO pp_mir_filas (programa_id, nivel, clave, orden, resumen_narrativo, indicador_numeros, medios_verificacion, supuestos)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, r.nivel, r.clave, i + 1, r.resumen_narrativo, r.indicador_numeros, r.medios_verificacion, r.supuestos])
    }
  }
  if (h.metas_resultados) {
    await reemplazar("pp_metas_resultados")
    for (let i = 0; i < h.metas_resultados.length; i++) {
      const r = h.metas_resultados[i]
      await client.query(`INSERT INTO pp_metas_resultados (programa_id, orden, indicador_numero, periodo, meta, resultado, cumplimiento, estatus, observaciones)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, i + 1, r.indicador_numero, r.periodo, r.meta, r.resultado, r.cumplimiento, r.estatus, r.observaciones])
    }
  }
  if (h.acciones_mejora) {
    await reemplazar("pp_acciones_mejora")
    for (let i = 0; i < h.acciones_mejora.length; i++) {
      const r = h.acciones_mejora[i]
      await client.query(`INSERT INTO pp_acciones_mejora (programa_id, orden, accion, unidad_responsable, fecha_inicio, fecha_conclusion, resultado_esperado, seguimiento, estatus)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, i + 1, r.accion, r.unidad_responsable, r.fecha_inicio, r.fecha_conclusion, r.resultado_esperado, r.seguimiento, r.estatus])
    }
  }
}


async function vinculacionDeLinea(planningId) {
  const { rows } = await pool.query(
    `SELECT to_jsonb(pt) AS pt, s.name AS estrategia_nombre, d.name AS dependencia
       FROM planning_templates pt
       LEFT JOIN strategies s   ON s.id = pt.strategy_id
       LEFT JOIN dependencies d ON d.id = pt.dependency_id
      WHERE pt.id = $1`, [planningId])
  if (!rows[0]) return null
  const p = rows[0].pt
  return {
    planning_template_id: p.id,
    strategy_id: p.strategy_id || null,
    dependency_id: p.dependency_id || null,
    dependencia: rows[0].dependencia || null,
    nomenclatura: p.nomenclatura || null,
    eje_rector: p.pmd_eje || null,
    tema: p.pmd_tema || null,
    politica_publica: p.pmd_politica_publica || null,
    objetivo_estrategico: p.pmd_objetivo || null,
    estrategia: p.pmd_estrategia || rows[0].estrategia_nombre || null,
    linea_accion: p.lineas_accion || null,
    ods: p.ods || null, 
  }
}

exports.vinculacion = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    if (!req.query.planning_template_id) return res.status(400).json({ error: "Indica planning_template_id." })
    const v = await vinculacionDeLinea(req.query.planning_template_id)
    if (!v) return res.status(404).json({ error: "Línea de acción no encontrada." })
    if (!veTodo(u) && v.dependency_id !== u.dependency_id) return res.status(403).json({ error: "Esa línea de acción es de otra dependencia." })
    res.json(v)
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP-FICHA] vinculacion:", e)
    res.status(500).json({ error: "No se pudo obtener la vinculación estratégica." })
  }
}

exports.lineasDisponibles = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    const params = []
    const where = []
    const dep = veTodo(u) ? req.query.dependency_id : u.dependency_id
    if (!veTodo(u) && !dep) return res.json([])
    if (dep) { params.push(dep); where.push(`pt.dependency_id = $${params.length}`) }
    if (req.query.q) { params.push(`%${String(req.query.q).trim()}%`); where.push(`(pt.nomenclatura ILIKE $${params.length} OR pt.lineas_accion ILIKE $${params.length})`) }
    const { rows } = await pool.query(
      `SELECT pt.id, pt.nomenclatura, pt.lineas_accion, pt.pmd_eje, pt.pmd_estrategia, pt.dependency_id
         FROM planning_templates pt ${where.length ? "WHERE " + where.join(" AND ") : ""}
        ORDER BY pt.nomenclatura LIMIT 200`, params)
    res.json(rows)
  } catch (e) {
    console.error("[PP-FICHA] lineas:", e)
    res.status(500).json({ error: "No se pudieron obtener las líneas de acción." })
  }
}

async function cargarFicha(id) {
  const { rows } = await pool.query(
    `SELECT pp.*,
            COALESCE(ig.nombre, pp.nombre) AS nombre,
            COALESCE(ig.clave_programatica, pp.clave_programatica) AS clave_programatica,
            COALESCE(ig.modalidad_programatica, pp.modalidad_programatica) AS modalidad_programatica,
            COALESCE(ig.unidad_responsable, pp.unidad_responsable) AS unidad_responsable,
            COALESCE(ig.area_ejecutora, pp.area_ejecutora) AS area_ejecutora,
            COALESCE(ig.fecha_elaboracion, pp.fecha_elaboracion) AS fecha_elaboracion,
            COALESCE(ig.responsable_integracion, pp.responsable_integracion) AS responsable_integracion,
            COALESCE(ig.cargo, pp.cargo) AS cargo,
            COALESCE(ig.correo_institucional, pp.correo_institucional) AS correo_institucional,
            COALESCE(ig.telefono_institucional, pp.telefono_institucional) AS telefono_institucional,
            COALESCE(ig.instrumento_diseno, pp.instrumento_diseno) AS instrumento_diseno,
            COALESCE(ig.isd, pp.isd) AS isd,
            COALESCE(ve.eje_rector, pp.eje_rector) AS eje_rector,
            COALESCE(ve.eje_transversal, pp.eje_transversal) AS eje_transversal,
            COALESCE(ve.politica_publica, pp.politica_publica) AS politica_publica,
            COALESCE(ve.objetivo_estrategico, pp.objetivo_estrategico) AS objetivo_estrategico,
            COALESCE(ve.estrategia, pp.estrategia) AS estrategia,
            COALESCE(ve.linea_accion, pp.linea_accion) AS linea_accion,
            COALESCE(ve.ods, pp.ods) AS ods,
            COALESCE(ve.instrumento_pnd, pp.instrumento_nacional_planeacion) AS instrumento_pnd,
            COALESCE(ve.instrumento_ped, pp.instrumento_estatal_planeacion) AS instrumento_ped,
            ve.programa_derivado AS programa_derivado,
            ve.objetivo_vinculado AS objetivo_vinculado,
            ve.contribucion AS contribucion,
            COALESCE(pr.problema_publico_d, pp.problematica_publica) AS problema_publico_d,
            COALESCE(pr.poblacion_afectada, pp.poblacion_area_afectada) AS poblacion_afectada,
            COALESCE(pr.ubicacion_territorial, pp.ubicacion_territorial) AS ubicacion_territorial,
            COALESCE(pr.magnitud, pp.magnitud) AS magnitud,
            COALESCE(pr.unidad_medida, pp.magnitud_unidad_medida) AS unidad_medida,
            COALESCE(pr.fuentes_informacion, pp.fuente_informacion) AS fuentes_informacion,
            COALESCE(pr.periodo, pp.anio_periodo_diagnostico::text) AS periodo,
            COALESCE(pr.antecedentes, pp.antecedentes) AS antecedentes,
            COALESCE(pr.causas_preliminares, pp.causas_preliminares) AS causas_preliminares,
            COALESCE(pr.efectos_preliminares, pp.efectos_preliminares) AS efectos_preliminares,
            COALESCE(pr.justificacion, pp.justificacion_intervencion) AS justificacion,
            COALESCE(ap.problema_central, pp.problema_central) AS problema_central,
            COALESCE(ap.efectos, '[]'::jsonb) AS arbol_efectos,
            COALESCE(ap.causas, '[]'::jsonb) AS arbol_causas,
            COALESCE(ao.objetivo_central, pp.objetivo_central) AS objetivo_central,
            COALESCE(ao.fines, '[]'::jsonb) AS arbol_fines,
            COALESCE(ao.medios, '[]'::jsonb) AS arbol_medios,
            dp.fin AS fin,
            dp.proposito AS proposito,
            COALESCE(dp.componentes, '[]'::jsonb) AS diseno_componentes,
            COALESCE(dp.poblacion_ref, pp.poblacion_referencia) AS poblacion_ref,
            COALESCE(dp.poblacion_potencial, pp.poblacion_potencial) AS poblacion_potencial,
            COALESCE(dp.poblacion_objetivo, pp.poblacion_objetivo) AS poblacion_objetivo,
            COALESCE(dp.poblacion_atendida, pp.poblacion_atendida_estimada) AS poblacion_atendida,
            COALESCE(dp.beneficiarios, pp.beneficiarios) AS beneficiarios,
            COALESCE(dp.area_enfoque, pp.area_enfoque) AS area_enfoque,
            COALESCE(dp.caracterizacion, pp.caracterizacion_poblacion) AS caracterizacion,
            COALESCE(dp.territorial, pp.cobertura_territorial) AS territorial,
            COALESCE(dp.poblacional, pp.cobertura_poblacional) AS poblacional,
            COALESCE(dp.temporal, pp.cobertura_temporal) AS temporal,
            COALESCE(dp.operativa, pp.cobertura_operativa) AS operativa,
            COALESCE(dp.referencia_geografica, pp.referencia_geografica) AS referencia_geografica,
            dp.ref_geo_lat AS ref_geo_lat,
            dp.ref_geo_lng AS ref_geo_lng,
            COALESCE(dp.bienes_servicios, '[]'::jsonb) AS diseno_bienes_servicios,
            ip.capitulos_gasto AS capitulos_gasto_pre,
            COALESCE(ip.presupuesto_total, pp.presupuesto_total, 0) AS presupuesto_total,
            COALESCE(ip.fuente_financiamiento, array_to_string(pp.fuentes_financiamiento, ', ')) AS fuente_financiamiento,
            COALESCE(ip.tipo_gasto, pp.tipo_gasto) AS tipo_gasto,
            COALESCE(ip.calendarizacion, '{}'::jsonb) AS calendarizacion_pre,
            COALESCE(ip.necesidades_cortoplazo, pp.necesidades_gasto_corto_plazo) AS necesidades_cortoplazo,
            COALESCE(ip.necesidades_largoplazo, pp.necesidades_gasto_mediano_plazo) AS necesidades_largoplazo,
            d.name AS dependencia
       FROM programas_presupuestarios pp
       LEFT JOIN pp_identificacion_general ig ON ig.programa_id = pp.id
       LEFT JOIN pp_vinculacion_estrategica ve ON ve.programa_id = pp.id
       LEFT JOIN pp_problema_publico pr ON pr.programa_id = pp.id
       LEFT JOIN pp_arbolproblemas ap ON ap.programa_id = pp.id
       LEFT JOIN pp_arbolobjetivos ao ON ao.programa_id = pp.id
       LEFT JOIN pp_diseno_programa dp ON dp.programa_id = pp.id
       LEFT JOIN pp_integracion_pre ip ON ip.programa_id = pp.id
       JOIN dependencies d ON d.id = pp.dependency_id
      WHERE pp.id = $1`, [id])
  if (!rows[0]) return null
  const q = (sql) => pool.query(sql, [id]).then((r) => r.rows)
  const [der, obj, bys, alt, selAlt, ind, mir, met, acc, val, resp, prelim] = await Promise.all([
    q("SELECT programa, objetivo_vinculado, contribucion FROM pp_programas_derivados WHERE programa_id=$1 ORDER BY orden"),
    q("SELECT numero, objetivo FROM pp_objetivos_especificos WHERE programa_id=$1 ORDER BY numero"),
    q("SELECT numero, bien_servicio, tipo, descripcion, poblacion_receptora, unidad_medida, evidencia FROM pp_bienes_servicios WHERE programa_id=$1 ORDER BY numero"),
    q("SELECT alternativa, tecnica, financiera, operativa, juridica, social, seleccionada FROM pp_alternativas WHERE programa_id=$1 ORDER BY orden"),
    q("SELECT id, orden, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada, alternativa_selec, justificacion_tecnica FROM pp_seleccion_alternativas WHERE programa_id=$1 ORDER BY orden"),
    q("SELECT * FROM pp_indicadores_registro WHERE programa_id=$1 ORDER BY numero"),
    q("SELECT nivel, clave, resumen_narrativo, indicador_numeros, medios_verificacion, supuestos FROM pp_mir_filas WHERE programa_id=$1 ORDER BY orden"),
    q("SELECT indicador_numero, periodo, meta, resultado, cumplimiento, estatus, observaciones FROM pp_metas_resultados WHERE programa_id=$1 ORDER BY orden"),
    q("SELECT accion, unidad_responsable, fecha_inicio, fecha_conclusion, resultado_esperado, seguimiento, estatus FROM pp_acciones_mejora WHERE programa_id=$1 ORDER BY orden"),
    q(`SELECT v.resultado_validacion, v.observaciones_generales, v.updated_at, u.name AS validado_por_nombre
         FROM pp_validacion v LEFT JOIN users u ON u.id = v.validado_por WHERE v.programa_id=$1`),
    q("SELECT responsabilidad, nombre_cargo, unidad_responsable, fecha FROM pp_responsables WHERE programa_id=$1"),
    q("SELECT nombre_indicador, dimension, frecuencia, meta_anual, medio_verificacion FROM pp_indicadores_preliminares WHERE programa_id=$1 ORDER BY orden"),
  ])
  const vinculacion = rows[0].planning_template_id ? await vinculacionDeLinea(rows[0].planning_template_id) : null
  const selAltFilas = selAlt
    .filter((r) => r.alternativa !== null || r.tecnica !== null || r.financiera !== null || r.operativa !== null || r.juridica !== null || r.social !== null || r.seleccionada)
    .map(({ id: rid, orden: rord, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada }) => ({
      id: rid, orden: rord, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada
    }))
  const alternativaSelec =
    selAlt.find((r) => r.seleccionada && r.alternativa_selec)?.alternativa_selec ??
    selAlt.find((r) => r.alternativa_selec)?.alternativa_selec ??
    rows[0].alternativa_seleccionada ??
    null
  const justificacionTecnica =
    selAlt.find((r) => r.seleccionada && r.justificacion_tecnica)?.justificacion_tecnica ??
    selAlt.find((r) => r.justificacion_tecnica)?.justificacion_tecnica ??
    rows[0].justificacion_tecnica ??
    null
  const alternativasFinal = selAltFilas.length > 0 ? selAltFilas : alt

  const estructura = mir.filter((r) => r.nivel === "componente").map((c) => ({
    componente: c.clave, descripcion: c.resumen_narrativo,
    actividades: mir.filter((a) => a.nivel === "actividad" && a.clave.startsWith(c.clave + ".")).map((a) => ({ clave: a.clave, descripcion: a.resumen_narrativo })),
  }))

  const orden = Object.fromEntries(RESPONSABILIDADES.map((r, i) => [r, i]))
  return {
    ...rows[0],
    instrumento_diseno: rows[0].instrumento_diseno ?? null,
    alternativa_selec: alternativaSelec,
    justificacion_tecnica: justificacionTecnica,
    vinculacion,
    programas_derivados: der, objetivos_especificos: obj, bienes_servicios: bys,
    alternativas: alternativasFinal,
    seleccion_alternativas: alternativasFinal,
    indicadores_registro: ind, mir, estructura_analitica: estructura,
    metas_resultados: met, acciones_mejora: acc,
    indicadores_preliminares: prelim,
    validacion: { ...(val[0] || { resultado_validacion: null, observaciones_generales: null }),
      responsables: resp.sort((a, b) => orden[a.responsabilidad] - orden[b.responsabilidad]) },
  }
}

exports.obtenerFicha = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    const f = await cargarFicha(req.params.id)
    if (!f) return res.status(404).json({ error: "Programa presupuestario no encontrado." })
    if (!veTodo(u) && !esMisma(u, f.dependency_id)) return res.status(403).json({ error: "No tienes acceso a este programa." })
    res.json(f)
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP-FICHA] obtener:", e)
    res.status(500).json({ error: "No se pudo obtener la ficha." })
  }
}


exports.guardarFicha = async (req, res) => {
  const client = await pool.connect()
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    const esDep = u.rol === ROL_DEPENDENCIA
    if (!esDep && !ROLES_TODAS.includes(u.rol)) return res.status(403).json({ error: "Tu rol no puede editar programas presupuestarios." })

    const act = await pool.query("SELECT dependency_id, estatus FROM programas_presupuestarios WHERE id=$1", [req.params.id])
    if (!act.rows[0]) return res.status(404).json({ error: "Programa presupuestario no encontrado." })
    if (esDep && !esMisma(u, act.rows[0].dependency_id)) return res.status(403).json({ error: "Solo puedes editar programas de tu dependencia." })
    if (esDep && act.rows[0].estatus === "validado") return res.status(409).json({ error: "El programa ya está validado; solo Planeación puede modificarlo." })

    const body = req.body || {}
    const campos = extraerCampos(body)
    const hijos = extraerHijos(body)

    if ("planning_template_id" in campos) {
      if (campos.planning_template_id) {
        const v = await vinculacionDeLinea(campos.planning_template_id)
        if (!v) return res.status(400).json({ error: "La línea de acción indicada no existe." })
        if (esDep && v.dependency_id !== u.dependency_id) return res.status(403).json({ error: "Esa línea de acción es de otra dependencia." })
        for (const k of VINCULADOS) campos[k] = v[k] ?? null
      } else {
        for (const k of VINCULADOS) delete campos[k]
      }
    } else if (act.rows[0] && VINCULADOS.some((k) => k in campos)) {
      const ya = await pool.query("SELECT planning_template_id FROM programas_presupuestarios WHERE id=$1", [req.params.id])
      if (ya.rows[0].planning_template_id) for (const k of VINCULADOS) delete campos[k]
    }
    if (esDep) { delete campos.ejercicio_fiscal }

    const selAltInput = extraerSeleccionAlternativas(body)
    const disenoInput = extraerDisenoPrograma(body)
    const intPreInput = extraerIntegracionPre(body)
    const errores = [
      ...validar(campos, hijos),
      ...validarSeleccionAlternativas(selAltInput),
      ...validarDisenoPrograma(disenoInput),
      ...validarIntegracionPre(intPreInput),
    ]
    if (hijos.mir || hijos.metas_resultados) {
      const cantidad = hijos.indicadores_registro
        ? hijos.indicadores_registro.length
        : (await pool.query("SELECT COUNT(*)::int n FROM pp_indicadores_registro WHERE programa_id=$1", [req.params.id])).rows[0].n
      for (const r of hijos.mir || []) for (const n of r.indicador_numeros) if (n < 1 || n > cantidad) errores.push(`La MIR apunta al indicador ${n}, que no existe.`)
      for (const r of hijos.metas_resultados || []) if (r.indicador_numero < 1 || r.indicador_numero > cantidad) errores.push(`Metas y resultados apunta al indicador ${r.indicador_numero}, que no existe.`)
    }
    if (errores.length) return res.status(400).json({ error: errores[0], errores })

    await client.query("BEGIN")
    const cols = Object.keys(campos)
    const vals = cols.map((c) => campos[c])
    const sets = cols.map((c, i) => `${c} = $${i + 1}`)
    sets.push(`updated_by = $${vals.length + 1}`, "updated_at = NOW()")
    vals.push(u.id, req.params.id)
    await client.query(`UPDATE programas_presupuestarios SET ${sets.join(", ")} WHERE id = $${vals.length}`, vals)
    await sincronizarIdentificacionGeneral(client, req.params.id, u.id)
    await sincronizarVinculacionEstrategica(client, req.params.id, extraerVinculacion(body), u.id)
    await sincronizarProblemaPublico(client, req.params.id, extraerProblemaPublico(body), u.id)
    await sincronizarArbolProblemas(client, req.params.id, extraerArbolProblemas(body), u.id)
    await sincronizarArbolObjetivos(client, req.params.id, extraerArbolObjetivos(body), u.id)
    await guardarHijos(client, req.params.id, hijos)
    await sincronizarSeleccionAlternativas(client, req.params.id, selAltInput, u.id)
    await sincronizarDisenoPrograma(client, req.params.id, disenoInput, u.id)
    await sincronizarIntegracionPre(client, req.params.id, intPreInput, u.id)
    await client.query("COMMIT")

    res.json(await cargarFicha(req.params.id))
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    if (["22P02", "22007", "22008", "22003"].includes(e.code)) return res.status(400).json({ error: "Dato con formato inválido (fecha, número o identificador)." })
    if (e.code === "23505") return res.status(409).json({ error: "Dato duplicado (nombre o clave programática repetidos, o MIR/alternativa duplicada)." })
    if (e.code === "23503") return res.status(400).json({ error: "La línea de acción o la estrategia indicada no existe." })
    if (e.code === "23514") return res.status(400).json({ error: "Algún valor no cumple las reglas de la ficha (calificaciones 1–3, fechas, montos)." })
    console.error("[PP-FICHA] guardar:", e)
    res.status(500).json({ error: "No se pudo guardar la ficha." })
  } finally {
    client.release()
  }
}

exports.obtenerValidacion = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    const p = await pool.query("SELECT dependency_id, estatus FROM programas_presupuestarios WHERE id=$1", [req.params.id])
    if (!p.rows[0]) return res.status(404).json({ error: "Programa presupuestario no encontrado." })
    if (!veTodo(u) && !esMisma(u, p.rows[0].dependency_id)) return res.status(403).json({ error: "No tienes acceso a este programa." })
    const f = await cargarFicha(req.params.id)
    res.json({ estatus: f.estatus, ...f.validacion, puede_editar: ROLES_VALIDACION.includes(u.rol) })
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP-FICHA] obtenerValidacion:", e)
    res.status(500).json({ error: "No se pudo obtener la validación." })
  }
}

exports.guardarValidacion = async (req, res) => {
  const client = await pool.connect()
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    if (!ROLES_VALIDACION.includes(u.rol)) return res.status(403).json({ error: "Solo Planeación Estratégica puede capturar la validación." })

    const p = await pool.query("SELECT id FROM programas_presupuestarios WHERE id=$1", [req.params.id])
    if (!p.rows[0]) return res.status(404).json({ error: "Programa presupuestario no encontrado." })

    const b = req.body || {}
    const resultado = vacio(b.resultado_validacion)
    if (resultado && !RESULTADOS.includes(resultado)) return res.status(400).json({ error: `Resultado inválido. Usa: ${RESULTADOS.join(", ")}.` })

    const resp = Array.isArray(b.responsables) ? b.responsables : null
    if (resp) {
      for (const r of resp) if (!RESPONSABILIDADES.includes(r.responsabilidad)) return res.status(400).json({ error: `Responsabilidad inválida. Usa: ${RESPONSABILIDADES.join(", ")}.` })
      if (new Set(resp.map((r) => r.responsabilidad)).size !== resp.length) return res.status(400).json({ error: "Cada responsabilidad (Elaboró, Revisó, Validó) solo puede aparecer una vez." })
    }
    if (resultado === "No procedente" && !vacio(b.observaciones_generales)) {
      return res.status(400).json({ error: "Si el programa no es procedente, indica las observaciones generales." })
    }

    await client.query("BEGIN")
    await client.query(
      `INSERT INTO pp_validacion (programa_id, resultado_validacion, observaciones_generales, validado_por, updated_at)
       VALUES ($1,$2,$3,$4,NOW())
       ON CONFLICT (programa_id) DO UPDATE SET
         resultado_validacion = CASE WHEN $5 THEN EXCLUDED.resultado_validacion ELSE pp_validacion.resultado_validacion END,
         observaciones_generales = CASE WHEN $6 THEN EXCLUDED.observaciones_generales ELSE pp_validacion.observaciones_generales END,
         validado_por = EXCLUDED.validado_por, updated_at = NOW()`,
      [req.params.id, resultado ?? null, vacio(b.observaciones_generales) ?? null, u.id,
       "resultado_validacion" in b, "observaciones_generales" in b])

    if (resp) {
      await client.query("DELETE FROM pp_responsables WHERE programa_id=$1", [req.params.id])
      for (const r of resp) {
        const nombre = vacio(r.nombre_cargo)
        if (!nombre) continue
        await client.query(`INSERT INTO pp_responsables (programa_id, responsabilidad, nombre_cargo, unidad_responsable, fecha) VALUES ($1,$2,$3,$4,$5)`,
          [req.params.id, r.responsabilidad, nombre, vacio(r.unidad_responsable), vacio(r.fecha)])
      }
    }
    if (resultado) {
      await client.query("UPDATE programas_presupuestarios SET estatus=$1, updated_by=$2, updated_at=NOW() WHERE id=$3",
        [RESULTADO_A_ESTATUS[resultado], u.id, req.params.id])
      await client.query("UPDATE pp_identificacion_general SET estatus=$1, updated_by=$2, updated_at=NOW() WHERE programa_id=$3",
        [RESULTADO_A_ESTATUS[resultado], u.id, req.params.id])
    }
    await client.query("COMMIT")
    const f = await cargarFicha(req.params.id)
    res.json({ estatus: f.estatus, ...f.validacion })
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    if (["22P02", "22007", "22008"].includes(e.code)) return res.status(400).json({ error: "Dato con formato inválido (revisa la fecha) o identificador incorrecto." })
    console.error("[PP-FICHA] guardarValidacion:", e)
    res.status(500).json({ error: "No se pudo guardar la validación." })
  } finally {
    client.release()
  }
}



// =====================================================================
// CRUD de programas presupuestarios (lo usa el frontend actual:
// ProgramasPresupuestarios.jsx -> /prefill, listado, /:id, POST, PUT, DELETE).
// Se conserva junto con los endpoints de ficha/validación de arriba.
// Los helpers llevan sufijo "Crud" para no chocar con los de la ficha.
// =====================================================================

const CAMPOS_TEXTO_CRUD = [
  "nombre", "clave_programatica", "modalidad_programatica", "instrumento_diseno", "isd", "tipo_formato", "unidad_responsable", "area_ejecutora",
  "responsable_integracion", "cargo", "correo_institucional", "telefono_institucional",
  "problematica_publica", "diagnostico_general", "justificacion_intervencion",
  "poblacion_area_afectada", "ubicacion_territorial", "magnitud_unidad_medida",
  "antecedentes", "causas_preliminares", "efectos_preliminares",
  "eje_rector", "eje_transversal", "politica_publica", "objetivo_estrategico", "estrategia", "linea_accion", "ods",
  "objetivo_institucional", "resultado_esperado", "contribucion_programa",
  "objetivo_general",
  "poblacion_potencial", "poblacion_objetivo", "poblacion_atendida_estimada", "metodo_cuantificacion", "fuente_informacion",
  "municipio", "localidades_beneficiadas", "colonias_beneficiadas", "cobertura_urbana", "cobertura_rural",
  "supuesto_estrategico", "supuesto_operativo", "supuesto_financiero", "supuesto_externo",
]
const CAMPOS_BOOL_CRUD = ["usa_mir", "usa_fime", "usa_fiseg"]
const CAMPOS_OTROS_CRUD = ["dependency_id", "strategy_id", "planning_template_id", "ejercicio_fiscal", "fecha_elaboracion", "estatus"]

const DIMENSIONES = ["Eficacia", "Eficiencia", "Calidad", "Economía"]
const ESTATUS = ["borrador", "en_revision", "validado", "rechazado"]

const puedeEscribir = (u) => ROLES_TODAS_DEPENDENCIAS.includes(u.rol) || ROLES_DEPENDENCIA.includes(u.rol)

function extraerCamposCrud(body) {
  const out = {}
  for (const c of CAMPOS_TEXTO_CRUD) if (c in body) out[c] = vacio(body[c])
  if ("instrumento_diseño" in body && !("instrumento_diseno" in out)) {
    out.instrumento_diseno = vacio(body["instrumento_diseño"])
  }
  if ("ISD" in body && !("isd" in out)) {
    out.isd = vacio(body.ISD)
  }
  if ("instrumento_pnd" in body && !("instrumento_nacional_planeacion" in out)) {
    out.instrumento_nacional_planeacion = vacio(body.instrumento_pnd)
  }
  if ("instrumento_ped" in body && !("instrumento_estatal_planeacion" in out)) {
    out.instrumento_estatal_planeacion = vacio(body.instrumento_ped)
  }
  if ("problema_publico_d" in body && !("problematica_publica" in out)) out.problematica_publica = vacio(body.problema_publico_d)
  if ("poblacion_afectada" in body && !("poblacion_area_afectada" in out)) out.poblacion_area_afectada = vacio(body.poblacion_afectada)
  if ("unidad_medida" in body && !("magnitud_unidad_medida" in out)) out.magnitud_unidad_medida = vacio(body.unidad_medida)
  if ("fuentes_informacion" in body && !("fuente_informacion" in out)) out.fuente_informacion = vacio(body.fuentes_informacion)
  if ("justificacion" in body && !("justificacion_intervencion" in out)) out.justificacion_intervencion = vacio(body.justificacion)
  if ("magnitud" in body) out.magnitud = num(body.magnitud)
  if ("periodo" in body) {
    const pStr = vacio(body.periodo)
    if (pStr && /^\d{4}$/.test(String(pStr))) {
      out.anio_periodo_diagnostico = Number(pStr)
    } else if (pStr === null) {
      out.anio_periodo_diagnostico = null
    }
  }
  for (const c of CAMPOS_BOOL_CRUD) if (c in body) out[c] = body[c] === true || body[c] === "true" || body[c] === 1
  for (const c of CAMPOS_OTROS_CRUD) if (c in body) out[c] = vacio(body[c])
  return out
}

function validarCrud(campos, hijos, esCreacion) {
  const errores = []
  if (esCreacion) {
    if (!campos.nombre) errores.push("El nombre del programa presupuestario es obligatorio.")
    if (!campos.dependency_id) errores.push("La dependencia responsable es obligatoria.")
    if (!campos.ejercicio_fiscal) errores.push("El ejercicio fiscal es obligatorio.")
  } else {
    if ("nombre" in campos && !campos.nombre) errores.push("El nombre no puede quedar vacío.")
    if ("ejercicio_fiscal" in campos && !campos.ejercicio_fiscal) errores.push("El ejercicio fiscal no puede quedar vacío.")
  }
  if (campos.ejercicio_fiscal != null) {
    const a = Number(campos.ejercicio_fiscal)
    if (!Number.isInteger(a) || a < 2024 || a > 2100) errores.push("Ejercicio fiscal inválido.")
  }
  if (campos.estatus && !ESTATUS.includes(campos.estatus)) errores.push("Estatus inválido.")
  if (campos.tipo_formato && !["DA", "DS", "FT"].includes(campos.tipo_formato)) {
    errores.push("Tipo de instrumento de diseño inválido. Usa: DA, DS o FT.")
  }
  if (campos.correo_institucional && !/^\S+@\S+\.\S+$/.test(campos.correo_institucional)) {
    errores.push("El correo institucional no tiene formato válido.")
  }
  if (campos.isd && String(campos.isd).length > 10) {
    errores.push("El campo ISD no puede exceder los 10 caracteres.")
  }
  if (campos.magnitud !== undefined && campos.magnitud !== null) {
    if (Number.isNaN(campos.magnitud) || campos.magnitud < 0) {
      errores.push("La magnitud debe ser un número mayor o igual a cero.")
    }
  }

  if (hijos.objetivos_especificos && hijos.objetivos_especificos.length > 5) {
    errores.push("Máximo 5 objetivos específicos.")
  }
  if (hijos.bienes_servicios && hijos.bienes_servicios.length > 5) {
    errores.push("Máximo 5 bienes o servicios.")
  }
  for (const i of hijos.indicadores || []) {
    if (i.dimension && !DIMENSIONES.includes(i.dimension)) {
      errores.push(`Dimensión inválida en indicador "${i.nombre_indicador || ""}". Usa: ${DIMENSIONES.join(", ")}.`)
    }
  }
  return errores
}

function extraerHijosCrud(body) {
  const h = {}
  const arr = (x) => (Array.isArray(x) ? x : null)

  const der = arr(body.programas_derivados)
  if (der) {
    h.programas_derivados = der
      .map((r) => ({ programa: vacio(r.programa), objetivo_vinculado: vacio(r.objetivo_vinculado) }))
      .filter((r) => r.programa)
  }
  const obj = arr(body.objetivos_especificos)
  if (obj) {
    h.objetivos_especificos = obj
      .map((r) => (typeof r === "string" ? vacio(r) : vacio(r?.objetivo)))
      .filter(Boolean)
  }
  const bys = arr(body.bienes_servicios)
  if (bys) {
    h.bienes_servicios = bys
      .map((r) => ({ bien_servicio: vacio(r.bien_servicio), unidad_medida: vacio(r.unidad_medida) }))
      .filter((r) => r.bien_servicio)
  }
  const ind = arr(body.indicadores)
  if (ind) {
    h.indicadores = ind
      .map((r) => ({
        nombre_indicador: vacio(r.nombre_indicador),
        dimension: vacio(r.dimension),
        frecuencia: vacio(r.frecuencia),
        meta_anual: vacio(r.meta_anual === undefined || r.meta_anual === null ? r.meta_anual : String(r.meta_anual)),
        medio_verificacion: vacio(r.medio_verificacion),
      }))
      .filter((r) => r.nombre_indicador)
  }
  return h
}

async function guardarHijosCrud(client, programaId, h) {
  if (h.programas_derivados) {
    await client.query("DELETE FROM pp_programas_derivados WHERE programa_id = $1", [programaId])
    for (let i = 0; i < h.programas_derivados.length; i++) {
      const r = h.programas_derivados[i]
      await client.query(
        `INSERT INTO pp_programas_derivados (programa_id, orden, programa, objetivo_vinculado)
         VALUES ($1,$2,$3,$4)`,
        [programaId, i + 1, r.programa, r.objetivo_vinculado]
      )
    }
  }
  if (h.objetivos_especificos) {
    await client.query("DELETE FROM pp_objetivos_especificos WHERE programa_id = $1", [programaId])
    for (let i = 0; i < h.objetivos_especificos.length; i++) {
      await client.query(
        `INSERT INTO pp_objetivos_especificos (programa_id, numero, objetivo) VALUES ($1,$2,$3)`,
        [programaId, i + 1, h.objetivos_especificos[i]]
      )
    }
  }
  if (h.bienes_servicios) {
    await client.query("DELETE FROM pp_bienes_servicios WHERE programa_id = $1", [programaId])
    for (let i = 0; i < h.bienes_servicios.length; i++) {
      const r = h.bienes_servicios[i]
      await client.query(
        `INSERT INTO pp_bienes_servicios (programa_id, numero, bien_servicio, unidad_medida)
         VALUES ($1,$2,$3,$4)`,
        [programaId, i + 1, r.bien_servicio, r.unidad_medida]
      )
    }
  }
  if (h.indicadores) {
    await client.query("DELETE FROM pp_indicadores_preliminares WHERE programa_id = $1", [programaId])
    for (let i = 0; i < h.indicadores.length; i++) {
      const r = h.indicadores[i]
      await client.query(
        `INSERT INTO pp_indicadores_preliminares
           (programa_id, orden, nombre_indicador, dimension, frecuencia, meta_anual, medio_verificacion)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [programaId, i + 1, r.nombre_indicador, r.dimension, r.frecuencia, r.meta_anual, r.medio_verificacion]
      )
    }
  }
}

async function cargarCompleto(programaId) {
  const { rows } = await pool.query(
    `SELECT pp.*,
            COALESCE(ig.nombre, pp.nombre) AS nombre,
            COALESCE(ig.clave_programatica, pp.clave_programatica) AS clave_programatica,
            COALESCE(ig.modalidad_programatica, pp.modalidad_programatica) AS modalidad_programatica,
            COALESCE(ig.unidad_responsable, pp.unidad_responsable) AS unidad_responsable,
            COALESCE(ig.area_ejecutora, pp.area_ejecutora) AS area_ejecutora,
            COALESCE(ig.fecha_elaboracion, pp.fecha_elaboracion) AS fecha_elaboracion,
            COALESCE(ig.responsable_integracion, pp.responsable_integracion) AS responsable_integracion,
            COALESCE(ig.cargo, pp.cargo) AS cargo,
            COALESCE(ig.correo_institucional, pp.correo_institucional) AS correo_institucional,
            COALESCE(ig.telefono_institucional, pp.telefono_institucional) AS telefono_institucional,
            COALESCE(ig.instrumento_diseno, pp.instrumento_diseno) AS instrumento_diseno,
            COALESCE(ig.isd, pp.isd) AS isd,
            COALESCE(ve.planning_template_id, pp.planning_template_id) AS planning_template_id,
            COALESCE(ve.strategy_id, pp.strategy_id) AS strategy_id,
            COALESCE(ve.eje_rector, pp.eje_rector) AS eje_rector,
            COALESCE(ve.eje_transversal, pp.eje_transversal) AS eje_transversal,
            COALESCE(ve.politica_publica, pp.politica_publica) AS politica_publica,
            COALESCE(ve.objetivo_estrategico, pp.objetivo_estrategico) AS objetivo_estrategico,
            COALESCE(ve.estrategia, pp.estrategia) AS estrategia,
            COALESCE(ve.linea_accion, pp.linea_accion) AS linea_accion,
            COALESCE(ve.ods, pp.ods) AS ods,
            COALESCE(ve.instrumento_pnd, pp.instrumento_nacional_planeacion) AS instrumento_pnd,
            COALESCE(ve.instrumento_ped, pp.instrumento_estatal_planeacion) AS instrumento_ped,
            ve.programa_derivado AS programa_derivado,
            ve.objetivo_vinculado AS objetivo_vinculado,
            ve.contribucion AS contribucion,
            COALESCE(pr.problema_publico_d, pp.problematica_publica) AS problema_publico_d,
            COALESCE(pr.poblacion_afectada, pp.poblacion_area_afectada) AS poblacion_afectada,
            COALESCE(pr.ubicacion_territorial, pp.ubicacion_territorial) AS ubicacion_territorial,
            COALESCE(pr.magnitud, pp.magnitud) AS magnitud,
            COALESCE(pr.unidad_medida, pp.magnitud_unidad_medida) AS unidad_medida,
            COALESCE(pr.fuentes_informacion, pp.fuente_informacion) AS fuentes_informacion,
            COALESCE(pr.periodo, pp.anio_periodo_diagnostico::text) AS periodo,
            COALESCE(pr.antecedentes, pp.antecedentes) AS antecedentes,
            COALESCE(pr.causas_preliminares, pp.causas_preliminares) AS causas_preliminares,
            COALESCE(pr.efectos_preliminares, pp.efectos_preliminares) AS efectos_preliminares,
            COALESCE(pr.justificacion, pp.justificacion_intervencion) AS justificacion,
            COALESCE(ap.problema_central, pp.problema_central) AS problema_central,
            COALESCE(ap.efectos, '[]'::jsonb) AS arbol_efectos,
            COALESCE(ap.causas, '[]'::jsonb) AS arbol_causas,
            COALESCE(ao.objetivo_central, pp.objetivo_central) AS objetivo_central,
            COALESCE(ao.fines, '[]'::jsonb) AS arbol_fines,
            COALESCE(ao.medios, '[]'::jsonb) AS arbol_medios,
            dp.fin AS fin,
            dp.proposito AS proposito,
            COALESCE(dp.componentes, '[]'::jsonb) AS diseno_componentes,
            COALESCE(dp.poblacion_ref, pp.poblacion_referencia) AS poblacion_ref,
            COALESCE(dp.poblacion_potencial, pp.poblacion_potencial) AS poblacion_potencial,
            COALESCE(dp.poblacion_objetivo, pp.poblacion_objetivo) AS poblacion_objetivo,
            COALESCE(dp.poblacion_atendida, pp.poblacion_atendida_estimada) AS poblacion_atendida,
            COALESCE(dp.beneficiarios, pp.beneficiarios) AS beneficiarios,
            COALESCE(dp.area_enfoque, pp.area_enfoque) AS area_enfoque,
            COALESCE(dp.caracterizacion, pp.caracterizacion_poblacion) AS caracterizacion,
            COALESCE(dp.territorial, pp.cobertura_territorial) AS territorial,
            COALESCE(dp.poblacional, pp.cobertura_poblacional) AS poblacional,
            COALESCE(dp.temporal, pp.cobertura_temporal) AS temporal,
            COALESCE(dp.operativa, pp.cobertura_operativa) AS operativa,
            COALESCE(dp.referencia_geografica, pp.referencia_geografica) AS referencia_geografica,
            dp.ref_geo_lat AS ref_geo_lat,
            dp.ref_geo_lng AS ref_geo_lng,
            COALESCE(dp.bienes_servicios, '[]'::jsonb) AS diseno_bienes_servicios,
            ip.capitulos_gasto AS capitulos_gasto_pre,
            COALESCE(ip.presupuesto_total, pp.presupuesto_total, 0) AS presupuesto_total,
            COALESCE(ip.fuente_financiamiento, array_to_string(pp.fuentes_financiamiento, ', ')) AS fuente_financiamiento,
            COALESCE(ip.tipo_gasto, pp.tipo_gasto) AS tipo_gasto,
            COALESCE(ip.calendarizacion, '{}'::jsonb) AS calendarizacion_pre,
            COALESCE(ip.necesidades_cortoplazo, pp.necesidades_gasto_corto_plazo) AS necesidades_cortoplazo,
            COALESCE(ip.necesidades_largoplazo, pp.necesidades_gasto_mediano_plazo) AS necesidades_largoplazo,
            d.name AS dependencia
       FROM programas_presupuestarios pp
       LEFT JOIN pp_identificacion_general ig ON ig.programa_id = pp.id
       LEFT JOIN pp_vinculacion_estrategica ve ON ve.programa_id = pp.id
       LEFT JOIN pp_problema_publico pr ON pr.programa_id = pp.id
       LEFT JOIN pp_arbolproblemas ap ON ap.programa_id = pp.id
       LEFT JOIN pp_arbolobjetivos ao ON ao.programa_id = pp.id
       LEFT JOIN pp_diseno_programa dp ON dp.programa_id = pp.id
       LEFT JOIN pp_integracion_pre ip ON ip.programa_id = pp.id
       JOIN dependencies d ON d.id = pp.dependency_id
      WHERE pp.id = $1`,
    [programaId]
  )
  if (!rows[0]) return null
  const [der, obj, bys, ind, selAltRes, altLegacyRes] = await Promise.all([
    pool.query("SELECT programa, objetivo_vinculado FROM pp_programas_derivados WHERE programa_id=$1 ORDER BY orden", [programaId]),
    pool.query("SELECT numero, objetivo FROM pp_objetivos_especificos WHERE programa_id=$1 ORDER BY numero", [programaId]),
    pool.query("SELECT numero, bien_servicio, unidad_medida FROM pp_bienes_servicios WHERE programa_id=$1 ORDER BY numero", [programaId]),
    pool.query(
      `SELECT nombre_indicador, dimension, frecuencia, meta_anual, medio_verificacion
         FROM pp_indicadores_preliminares WHERE programa_id=$1 ORDER BY orden`,
      [programaId]
    ),
    pool.query(
      `SELECT id, orden, alternativa, tecnica, financiera, operativa, juridica, social,
              seleccionada, alternativa_selec, justificacion_tecnica
         FROM pp_seleccion_alternativas WHERE programa_id=$1 ORDER BY orden`,
      [programaId]
    ),
    pool.query(
      `SELECT id, orden, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada
         FROM pp_alternativas WHERE programa_id=$1 ORDER BY orden`,
      [programaId]
    ),
  ])

  const selAltRows = selAltRes.rows || []
  const selAltLimpias = selAltRows
    .filter(
      (r) =>
        r.alternativa !== null ||
        r.tecnica !== null ||
        r.financiera !== null ||
        r.operativa !== null ||
        r.juridica !== null ||
        r.social !== null ||
        r.seleccionada
    )
    .map(({ id, orden, alternativa, tecnica, financiera, operativa, juridica, social, seleccionada }) => ({
      id,
      orden,
      alternativa,
      tecnica,
      financiera,
      operativa,
      juridica,
      social,
      seleccionada,
    }))
  const seleccionAlternativas = selAltLimpias.length > 0 ? selAltLimpias : (altLegacyRes.rows || [])
  const alternativaSelec =
    selAltRows.find((r) => r.seleccionada && r.alternativa_selec)?.alternativa_selec ??
    selAltRows.find((r) => r.alternativa_selec)?.alternativa_selec ??
    rows[0].alternativa_seleccionada ??
    null
  const justificacionTecnica =
    selAltRows.find((r) => r.seleccionada && r.justificacion_tecnica)?.justificacion_tecnica ??
    selAltRows.find((r) => r.justificacion_tecnica)?.justificacion_tecnica ??
    rows[0].justificacion_tecnica ??
    null

  return {
    ...rows[0],
    alternativa_selec: alternativaSelec,
    justificacion_tecnica: justificacionTecnica,
    seleccion_alternativas: seleccionAlternativas,
    programas_derivados: der.rows,
    objetivos_especificos: obj.rows,
    bienes_servicios: bys.rows,
    indicadores: ind.rows,
  }
}

function errorBD(res, e, accion) {
  console.error(`[PP] Error al ${accion}:`, e)
  if (e.code === "23505") {
    return res.status(409).json({ error: "Ya existe un programa con ese nombre o esa clave programática en la misma dependencia y ejercicio." })
  }
  if (e.code === "23503") {
    return res.status(400).json({ error: "La dependencia o la estrategia indicada no existe." })
  }
  return res.status(500).json({ error: `No se pudo ${accion} el programa presupuestario.` })
}


exports.prefill = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    let dependencia = null
    if (u.dependency_id) {
      const r = await pool.query("SELECT id, name FROM dependencies WHERE id = $1", [u.dependency_id])
      dependencia = r.rows[0] || null
    }
    const hoy = new Date()
    res.json({
      dependency_id: dependencia?.id || null,
      dependencia: dependencia?.name || null,
      ejercicio_fiscal: hoy.getFullYear(),
      fecha_elaboracion: hoy.toISOString().slice(0, 10),
      responsable_integracion: u.name || null,
      cargo: u.dependency_position || null,
      correo_institucional: u.email || null,
    })
  } catch (e) {
    console.error("[PP] prefill:", e)
    res.status(500).json({ error: "No se pudo obtener la información previa." })
  }
}


exports.catalogos = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const [programasRes, depsRes] = await Promise.all([
      pool.query(`SELECT id, clave, descripcion FROM cat_programas ORDER BY clave`),
      pool.query(`
        SELECT d.id, d.name, d.abreviatura
          FROM dependencies d
         WHERE d.id NOT IN (
           SELECT dependency_id
             FROM dep_agrupaciones
            WHERE dependency_id != grupo_id
         )
         ORDER BY d.name
      `),
    ])

    res.json({
      programas: programasRes.rows,
      dependencias: depsRes.rows,
    })
  } catch (e) {
    console.error("[PP] catalogos:", e)
    res.status(500).json({ error: "No se pudieron obtener los catálogos." })
  }
}

exports.presupuestoCipPorCapitulo = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const depId = req.params.dependency_id
    if (!depId) return res.status(400).json({ error: "Indica dependency_id." })
    if (!veTodo(u) && !esMisma(u, depId)) {
      return res.status(403).json({ error: "Solo puedes consultar el presupuesto CIP de tu dependencia." })
    }

    const anio = Number(req.query.anio) || new Date().getFullYear()
    const capitulo = req.query.capitulo ? String(req.query.capitulo).trim() : ""
    if (capitulo && !CAPITULOS_VALIDOS.includes(capitulo)) {
      return res.status(400).json({ error: "Capítulo inválido. Usa 1000 a 9000." })
    }

    const cipIdsRaw = req.query.cip_ids
      ? String(req.query.cip_ids).split(",").map((s) => s.trim()).filter(Boolean)
      : []

    const paramsBase = [depId, anio]
    let filtroCips = ""
    if (cipIdsRaw.length > 0) {
      paramsBase.push(cipIdsRaw)
      filtroCips = `AND cp.id = ANY($${paramsBase.length}::uuid[])`
    }

    // 1. Resumen por cada capítulo (1000..9000) para el dropdown
    const [catCapsRes, resumenCapsRes] = await Promise.all([
      pool.query(
        `SELECT clave, descripcion, capitulo
           FROM cat_partidas
          WHERE clave IN ('1000','2000','3000','4000','5000','6000','7000','8000','9000')
          ORDER BY clave`
      ),
      pool.query(
        `WITH deps_relacionadas AS (
           SELECT $1::uuid AS id
           UNION
           SELECT dependency_id FROM dep_agrupaciones WHERE grupo_id = $1::uuid
           UNION
           SELECT grupo_id FROM dep_agrupaciones WHERE dependency_id = $1::uuid
         )
         SELECT (LEFT(BTRIM(d.partida_clave), 1) || '000') AS capitulo_clave,
                COUNT(DISTINCT cp.id)::int AS proyectos_count,
                COUNT(d.id)::int AS partidas_count,
                ROUND(COALESCE(SUM(COALESCE(d.importe_con_iva, 0)), 0), 2)::float8 AS presupuesto_total
           FROM cip_proyectos cp
           JOIN cip_desglose_presupuesto d ON d.proyecto_id = cp.id
          WHERE cp.dependency_id IN (SELECT id FROM deps_relacionadas)
            AND cp.anio = $2
            AND d.partida_clave IS NOT NULL
            AND LEFT(BTRIM(d.partida_clave), 1) BETWEEN '1' AND '9'
            ${filtroCips}
          GROUP BY LEFT(BTRIM(d.partida_clave), 1)`,
        paramsBase
      ),
    ])

    const resumenMap = new Map(resumenCapsRes.rows.map((r) => [r.capitulo_clave, r]))
    const nombresFallback = {
      "1000": "SERVICIOS PERSONALES",
      "2000": "MATERIALES Y SUMINISTROS",
      "3000": "SERVICIOS GENERALES",
      "4000": "TRANSFERENCIAS, ASIGNACIONES, SUBSIDIOS Y OTRAS AYUDAS",
      "5000": "BIENES MUEBLES, INMUEBLES E INTANGIBLES",
      "6000": "INVERSIÓN PÚBLICA",
      "7000": "INVERSIONES FINANCIERAS Y OTRAS PROVISIONES",
      "8000": "PARTICIPACIONES Y APORTACIONES",
      "9000": "DEUDA PÚBLICA",
    }
    const catMap = new Map(catCapsRes.rows.map((r) => [r.clave, r.descripcion]))
    const capitulos = CAPITULOS_VALIDOS.map((clave) => {
      const stat = resumenMap.get(clave)
      return {
        clave,
        descripcion: catMap.get(clave) || nombresFallback[clave] || `CAPÍTULO ${clave}`,
        proyectos_count: stat?.proyectos_count || 0,
        partidas_count: stat?.partidas_count || 0,
        presupuesto_total: stat?.presupuesto_total || 0,
      }
    })

    if (!capitulo) {
      return res.json({
        anio,
        capitulo: null,
        alcance: cipIdsRaw.length > 0 ? "componentes_seleccionados" : "todas_dependencia",
        capitulos,
        presupuesto_total: 0,
        totales_mensuales: null,
        por_partida: [],
        por_proyecto: [],
        fuentes_sugeridas: [],
      })
    }

    const digito = capitulo[0]
    const paramsDet = [...paramsBase, digito]
    const idxDigito = paramsDet.length

    const detRes = await pool.query(
      `WITH deps_relacionadas AS (
         SELECT $1::uuid AS id
         UNION
         SELECT dependency_id FROM dep_agrupaciones WHERE grupo_id = $1::uuid
         UNION
         SELECT grupo_id FROM dep_agrupaciones WHERE dependency_id = $1::uuid
       )
       SELECT cp.id AS proyecto_id,
              cp.folio,
              BTRIM(cp.nombre_proyecto) AS nombre_proyecto,
              cp.fuente_financiamiento_1,
              cp.fuente_financiamiento_2,
              cp.otra_fuente,
              BTRIM(d.partida_clave) AS partida_clave,
              COALESCE(NULLIF(BTRIM(d.descripcion), ''), NULLIF(BTRIM(d.partida_desc), ''), 'Sin descripción') AS descripcion,
              ROUND(COALESCE(d.importe_con_iva, 0), 2)::float8 AS presupuestado,
              ROUND(COALESCE(c.enero, 0), 2)::float8 AS enero,
              ROUND(COALESCE(c.febrero, 0), 2)::float8 AS febrero,
              ROUND(COALESCE(c.marzo, 0), 2)::float8 AS marzo,
              ROUND(COALESCE(c.abril, 0), 2)::float8 AS abril,
              ROUND(COALESCE(c.mayo, 0), 2)::float8 AS mayo,
              ROUND(COALESCE(c.junio, 0), 2)::float8 AS junio,
              ROUND(COALESCE(c.julio, 0), 2)::float8 AS julio,
              ROUND(COALESCE(c.agosto, 0), 2)::float8 AS agosto,
              ROUND(COALESCE(c.septiembre, 0), 2)::float8 AS septiembre,
              ROUND(COALESCE(c.octubre, 0), 2)::float8 AS octubre,
              ROUND(COALESCE(c.noviembre, 0), 2)::float8 AS noviembre,
              ROUND(COALESCE(c.diciembre, 0), 2)::float8 AS diciembre,
              ROUND(COALESCE(c.total, 0), 2)::float8 AS total_calendarizado
         FROM cip_proyectos cp
         JOIN cip_desglose_presupuesto d ON d.proyecto_id = cp.id
         LEFT JOIN cip_calendario c ON c.desglose_id = d.id
        WHERE cp.dependency_id IN (SELECT id FROM deps_relacionadas)
          AND cp.anio = $2
          AND d.partida_clave IS NOT NULL
          AND LEFT(BTRIM(d.partida_clave), 1) = $${idxDigito}
          ${filtroCips}
        ORDER BY BTRIM(d.partida_clave) ASC, cp.folio ASC, cp.nombre_proyecto ASC`,
      paramsDet
    )

    const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100

    let presupuestoTotal = 0
    const totalesMensuales = { enero: 0, febrero: 0, marzo: 0, abril: 0, mayo: 0, junio: 0, julio: 0, agosto: 0, septiembre: 0, octubre: 0, noviembre: 0, diciembre: 0, total: 0 }
    const partidasMap = new Map()
    const fuentesSet = new Set()
    const porProyecto = []

    for (const r of detRes.rows) {
      presupuestoTotal = round2(presupuestoTotal + r.presupuestado)
      const totalFila = round2(MESES.reduce((acc, m) => acc + Number(r[m] || 0), 0))
      for (const m of MESES) {
        totalesMensuales[m] = round2(totalesMensuales[m] + Number(r[m] || 0))
      }
      totalesMensuales.total = round2(totalesMensuales.total + totalFila)

      if (r.fuente_financiamiento_1 && String(r.fuente_financiamiento_1).trim()) fuentesSet.add(String(r.fuente_financiamiento_1).trim())
      if (r.fuente_financiamiento_2 && String(r.fuente_financiamiento_2).trim()) fuentesSet.add(String(r.fuente_financiamiento_2).trim())
      if (r.otra_fuente && String(r.otra_fuente).trim()) fuentesSet.add(String(r.otra_fuente).trim())

      porProyecto.push({
        proyecto_id: r.proyecto_id,
        folio: r.folio || null,
        nombre_proyecto: r.nombre_proyecto,
        partida_clave: r.partida_clave,
        descripcion: r.descripcion,
        presupuestado: r.presupuestado,
        enero: r.enero, febrero: r.febrero, marzo: r.marzo, abril: r.abril,
        mayo: r.mayo, junio: r.junio, julio: r.julio, agosto: r.agosto,
        septiembre: r.septiembre, octubre: r.octubre, noviembre: r.noviembre, diciembre: r.diciembre,
        total: totalFila,
      })

      if (!partidasMap.has(r.partida_clave)) {
        partidasMap.set(r.partida_clave, {
          partida_clave: r.partida_clave,
          descripcion: r.descripcion,
          proyectos_ids: new Set(),
          presupuestado: 0,
          enero: 0, febrero: 0, marzo: 0, abril: 0, mayo: 0, junio: 0,
          julio: 0, agosto: 0, septiembre: 0, octubre: 0, noviembre: 0, diciembre: 0,
          total: 0,
        })
      }
      const pEntry = partidasMap.get(r.partida_clave)
      pEntry.proyectos_ids.add(r.proyecto_id)
      pEntry.presupuestado = round2(pEntry.presupuestado + r.presupuestado)
      for (const m of MESES) pEntry[m] = round2(pEntry[m] + Number(r[m] || 0))
      pEntry.total = round2(pEntry.total + totalFila)
    }

    const porPartida = Array.from(partidasMap.values()).map(({ proyectos_ids, ...rest }) => ({
      ...rest,
      proyectos_count: proyectos_ids.size,
    }))

    res.json({
      anio,
      capitulo,
      alcance: cipIdsRaw.length > 0 ? "componentes_seleccionados" : "todas_dependencia",
      capitulos,
      presupuesto_total: presupuestoTotal,
      totales_mensuales: totalesMensuales,
      por_partida: porPartida,
      por_proyecto: porProyecto,
      fuentes_sugeridas: Array.from(fuentesSet),
    })
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP] presupuestoCipPorCapitulo:", e)
    res.status(500).json({ error: "No se pudo calcular la integración presupuestaria desde CIP." })
  }
}

exports.cipsPorDependencia = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const depId = req.params.dependency_id
    if (!depId) return res.status(400).json({ error: "Indica dependency_id." })
    if (!veTodo(u) && !esMisma(u, depId)) {
      return res.status(403).json({ error: "Solo puedes consultar los proyectos CIP de tu dependencia." })
    }

    const { rows } = await pool.query(
      `WITH deps_relacionadas AS (
         SELECT $1::uuid AS id
         UNION
         SELECT dependency_id FROM dep_agrupaciones WHERE grupo_id = $1::uuid
         UNION
         SELECT grupo_id FROM dep_agrupaciones WHERE dependency_id = $1::uuid
       )
       SELECT id, folio, anio, BTRIM(nombre_proyecto) AS nombre_proyecto,
              unidad_responsable, estado
         FROM cip_proyectos
        WHERE dependency_id IN (SELECT id FROM deps_relacionadas)
          AND nombre_proyecto IS NOT NULL
          AND BTRIM(nombre_proyecto) <> ''
        ORDER BY anio DESC NULLS LAST, created_at DESC, nombre_proyecto ASC`,
      [depId]
    )

    res.json({ cips: rows })
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP] cipsPorDependencia:", e)
    res.status(500).json({ error: "No se pudieron obtener los proyectos CIP de la dependencia." })
  }
}

exports.unidadesResponsables = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const depId = req.params.dependency_id
    if (!depId) return res.status(400).json({ error: "Indica dependency_id." })
    if (!veTodo(u) && !esMisma(u, depId)) {
      return res.status(403).json({ error: "Solo puedes consultar unidades responsables de tu dependencia." })
    }

    const { rows } = await pool.query(
      `WITH deps_relacionadas AS (
         SELECT $1::uuid AS id
         UNION
         SELECT dependency_id FROM dep_agrupaciones WHERE grupo_id = $1::uuid
         UNION
         SELECT grupo_id FROM dep_agrupaciones WHERE dependency_id = $1::uuid
       ),
       todas AS (
         SELECT BTRIM(unidad_responsable) AS ur
           FROM cip_proyectos
          WHERE dependency_id IN (SELECT id FROM deps_relacionadas)
            AND unidad_responsable IS NOT NULL
            AND BTRIM(unidad_responsable) <> ''
         UNION
         SELECT BTRIM(unidad_responsable) AS ur
           FROM pp_identificacion_general
          WHERE dependency_id IN (SELECT id FROM deps_relacionadas)
            AND unidad_responsable IS NOT NULL
            AND BTRIM(unidad_responsable) <> ''
       )
       SELECT DISTINCT ON (LOWER(ur)) ur
         FROM todas
        ORDER BY LOWER(ur), LENGTH(ur) DESC`,
      [depId]
    )

    let unidades = rows.map((r) => r.ur).sort((a, b) => a.localeCompare(b, "es"))

    if (unidades.length === 0) {
      const depRow = await pool.query("SELECT name FROM dependencies WHERE id = $1", [depId])
      if (depRow.rows[0]?.name) unidades = [depRow.rows[0].name]
    }

    res.json({ unidades_responsables: unidades })
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador de dependencia inválido." })
    console.error("[PP] unidadesResponsables:", e)
    res.status(500).json({ error: "No se pudieron obtener las unidades responsables." })
  }
}

exports.catalogosVinculacion = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const depId = req.params.dependency_id
    if (!depId) return res.status(400).json({ error: "Indica dependency_id." })
    if (!veTodo(u) && !esMisma(u, depId)) {
      return res.status(403).json({ error: "Solo puedes consultar vinculación de tu dependencia." })
    }

    const [pmdRows, ejesPmdRes, transvRes, odsRes, pndRes, pedRes] = await Promise.all([
      pool.query(
        `WITH deps_relacionadas AS (
           SELECT $1::uuid AS id
           UNION
           SELECT dependency_id FROM dep_agrupaciones WHERE grupo_id = $1::uuid
           UNION
           SELECT grupo_id FROM dep_agrupaciones WHERE dependency_id = $1::uuid
         )
         SELECT
           pt.id AS planning_template_id,
           pt.strategy_id,
           BTRIM(COALESCE(pt.pmd_eje, '')) AS eje_rector,
           BTRIM(COALESCE(pt.pmd_politica_publica, '')) AS politica_publica,
           BTRIM(COALESCE(pt.pmd_objetivo, '')) AS objetivo_estrategico,
           BTRIM(COALESCE(pt.pmd_estrategia, s.name, '')) AS estrategia,
           BTRIM(COALESCE(pt.lineas_accion, '')) AS linea_accion,
           BTRIM(COALESCE(pt.nomenclatura, '')) AS nomenclatura
         FROM planning_templates pt
         LEFT JOIN strategies s ON s.id = pt.strategy_id
         WHERE pt.dependency_id IN (SELECT id FROM deps_relacionadas)
           AND (pt.pmd_eje IS NOT NULL OR pt.pmd_estrategia IS NOT NULL OR pt.lineas_accion IS NOT NULL)
         UNION ALL
         SELECT
           NULL::uuid AS planning_template_id,
           NULL::uuid AS strategy_id,
           BTRIM(COALESCE(na.eje_pmd, '')) AS eje_rector,
           BTRIM(COALESCE(na.politica_publica, '')) AS politica_publica,
           BTRIM(COALESCE(na.objetivo, '')) AS objetivo_estrategico,
           BTRIM(COALESCE(na.estrategia, '')) AS estrategia,
           BTRIM(COALESCE(CASE WHEN la.id IS NOT NULL THEN CONCAT(la.nomenclatura, ' ', la.descripcion) ELSE '' END, '')) AS linea_accion,
           BTRIM(COALESCE(la.nomenclatura, '')) AS nomenclatura
         FROM nueva_alineacion na
         LEFT JOIN lineas_accion la ON la.alineacion_id = na.id
         WHERE na.dependencia_id IN (SELECT id FROM deps_relacionadas)
         ORDER BY eje_rector, politica_publica, estrategia, nomenclatura`,
        [depId]
      ),
      pool.query(`SELECT id, tipo_eje, nombre FROM pmd_ejes ORDER BY id`),
      pool.query(
        `SELECT 'PMD' AS origen, id, 'Política Transversal' AS tipo_eje, nombre, descripcion, periodo
           FROM pmd_ejes_transversales
          WHERE activo = TRUE
          ORDER BY id`
      ),
      pool.query(`SELECT id, numero, codigo, nombre FROM ods_objetivos ORDER BY numero`),
      pool.query(`SELECT id, tipo_eje, nombre FROM pnd_ejes ORDER BY id`),
      pool.query(`SELECT id, tipo_eje, nombre FROM ped_ejes ORDER BY id`),
    ])

    res.json({
      alineacion_pmd: pmdRows.rows,
      ejes_rectores: ejesPmdRes.rows,
      ejes_transversales: transvRes.rows,
      ods: odsRes.rows,
      pnd: pndRes.rows,
      ped: pedRes.rows,
    })
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador de dependencia inválido." })
    console.error("[PP] catalogosVinculacion:", e)
    res.status(500).json({ error: "No se pudieron obtener los catálogos de vinculación estratégica." })
  }
}

exports.listar = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const where = []
    const params = []
    const add = (sql, v) => { params.push(v); where.push(sql.replace("?", `$${params.length}`)) }

    if (!veTodo(u)) {
      if (!u.dependency_id) return res.json({ data: [], total: 0, page: 1, limit: 20 })
      add("pp.dependency_id = ?", u.dependency_id)
    } else if (req.query.dependency_id) {
      add("pp.dependency_id = ?", req.query.dependency_id)
    }
    if (req.query.anio) add("pp.ejercicio_fiscal = ?", Number(req.query.anio))
    if (req.query.estatus) add("pp.estatus = ?", req.query.estatus)
    if (req.query.tipo_formato) add("COALESCE(pp.tipo_formato, 'DA') = ?", String(req.query.tipo_formato).toUpperCase())
    if (req.query.q) {
      params.push(`%${String(req.query.q).trim()}%`)
      const p = `$${params.length}`
      where.push(`(pp.nombre ILIKE ${p} OR pp.clave_programatica ILIKE ${p} OR d.name ILIKE ${p})`)
    }

    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20))
    const offset = (page - 1) * limit
    const w = where.length ? `WHERE ${where.join(" AND ")}` : ""

    const [datos, total] = await Promise.all([
      pool.query(
        `SELECT pp.id,
                COALESCE(ig.nombre, pp.nombre) AS nombre,
                COALESCE(ig.clave_programatica, pp.clave_programatica) AS clave_programatica,
                COALESCE(ig.modalidad_programatica, pp.modalidad_programatica) AS modalidad_programatica,
                COALESCE(ig.instrumento_diseno, pp.instrumento_diseno) AS instrumento_diseno,
                COALESCE(ig.isd, pp.isd) AS isd,
                COALESCE(pp.tipo_formato, 'DA') AS tipo_formato,
                COALESCE(ig.ejercicio_fiscal, pp.ejercicio_fiscal) AS ejercicio_fiscal,
                COALESCE(ig.estatus, pp.estatus) AS estatus,
                pp.dependency_id,
                d.name AS dependencia,
                COALESCE(ig.unidad_responsable, pp.unidad_responsable) AS unidad_responsable,
                COALESCE(ig.fecha_elaboracion, pp.fecha_elaboracion) AS fecha_elaboracion,
                COALESCE(ig.updated_at, pp.updated_at) AS updated_at,
                ip.capitulos_gasto AS capitulos_gasto_pre,
                COALESCE(ip.presupuesto_total, pp.presupuesto_total, 0) AS presupuesto_total,
                (
                  1
                  + CASE WHEN ve.programa_id IS NOT NULL AND (ve.eje_rector IS NOT NULL OR ve.estrategia IS NOT NULL OR ve.ods IS NOT NULL) THEN 1 ELSE 0 END
                  + CASE WHEN pr.programa_id IS NOT NULL AND (pr.problema_publico_d IS NOT NULL OR pr.justificacion IS NOT NULL) THEN 1 ELSE 0 END
                  + CASE WHEN ap.programa_id IS NOT NULL AND ap.problema_central IS NOT NULL THEN 1 ELSE 0 END
                  + CASE WHEN ao.programa_id IS NOT NULL AND ao.objetivo_central IS NOT NULL THEN 1 ELSE 0 END
                  + CASE WHEN EXISTS (SELECT 1 FROM pp_seleccion_alternativas sa WHERE sa.programa_id = pp.id) THEN 1 ELSE 0 END
                  + CASE WHEN dp.programa_id IS NOT NULL AND (dp.fin IS NOT NULL OR dp.proposito IS NOT NULL OR dp.poblacion_objetivo IS NOT NULL OR jsonb_array_length(dp.componentes) > 0) THEN 1 ELSE 0 END
                  + CASE WHEN ip.programa_id IS NOT NULL AND (ip.capitulos_gasto IS NOT NULL OR ip.presupuesto_total > 0) THEN 1 ELSE 0 END
                )::int AS modulos_completados
           FROM programas_presupuestarios pp
           LEFT JOIN pp_identificacion_general ig ON ig.programa_id = pp.id
           LEFT JOIN pp_vinculacion_estrategica ve ON ve.programa_id = pp.id
           LEFT JOIN pp_problema_publico pr ON pr.programa_id = pp.id
           LEFT JOIN pp_arbolproblemas ap ON ap.programa_id = pp.id
           LEFT JOIN pp_arbolobjetivos ao ON ao.programa_id = pp.id
           LEFT JOIN pp_diseno_programa dp ON dp.programa_id = pp.id
           LEFT JOIN pp_integracion_pre ip ON ip.programa_id = pp.id
           JOIN dependencies d ON d.id = pp.dependency_id
           ${w}
          ORDER BY pp.ejercicio_fiscal DESC, d.name, pp.nombre
          LIMIT ${limit} OFFSET ${offset}`,
        params
      ),
      pool.query(
        `SELECT COUNT(*)::int AS n
           FROM programas_presupuestarios pp
           JOIN dependencies d ON d.id = pp.dependency_id
           ${w}`,
        params
      ),
    ])
    res.json({ data: datos.rows, total: total.rows[0].n, page, limit })
  } catch (e) {
    console.error("[PP] listar:", e)
    res.status(500).json({ error: "No se pudo obtener el listado de programas presupuestarios." })
  }
}


exports.obtener = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })

    const prog = await cargarCompleto(req.params.id)
    if (!prog) return res.status(404).json({ error: "Programa presupuestario no encontrado." })
    if (!veTodo(u) && !esMisma(u, prog.dependency_id)) {
      return res.status(403).json({ error: "No tienes acceso a este programa." })
    }
    res.json(prog)
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP] obtener:", e)
    res.status(500).json({ error: "No se pudo obtener el programa presupuestario." })
  }
}


exports.crear = async (req, res) => {
  const client = await pool.connect()
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    if (!puedeEscribir(u)) return res.status(403).json({ error: "Tu rol no puede crear programas presupuestarios." })

    const campos = extraerCamposCrud(req.body || {})
    const hijos = extraerHijosCrud(req.body || {})

    if (ROLES_DEPENDENCIA.includes(u.rol)) {
      if (!u.dependency_id) return res.status(403).json({ error: "Tu usuario no tiene dependencia asignada." })
      campos.dependency_id = u.dependency_id
    }
    if (!ROLES_TODAS_DEPENDENCIAS.includes(u.rol)) campos.estatus = "borrador"
    if (!campos.tipo_formato) campos.tipo_formato = "DA"
    if (!campos.instrumento_diseno) {
      const NOMBRES_ID = { DA: "Diagnóstico Ampliado", DS: "Diagnóstico Simplificado", FT: "Ficha Técnica" }
      campos.instrumento_diseno = NOMBRES_ID[campos.tipo_formato] || "Diagnóstico Ampliado"
    }

    if (campos.nombre && !campos.clave_programatica) {
      const cat = await pool.query(
        "SELECT clave FROM cat_programas WHERE LOWER(BTRIM(descripcion)) = LOWER(BTRIM($1)) LIMIT 1",
        [campos.nombre]
      )
      if (cat.rows[0]?.clave) campos.clave_programatica = cat.rows[0].clave
    }

    const arbolInput = extraerArbolProblemas(req.body)
    const arbolObjInput = extraerArbolObjetivos(req.body)
    const selAltInput = extraerSeleccionAlternativas(req.body)
    const disenoInput = extraerDisenoPrograma(req.body)
    const intPreInput = extraerIntegracionPre(req.body)
    const errores = [
      ...validarCrud(campos, hijos, true),
      ...validarArbolProblemas(arbolInput),
      ...validarArbolObjetivos(arbolObjInput),
      ...validarSeleccionAlternativas(selAltInput),
      ...validarDisenoPrograma(disenoInput),
      ...validarIntegracionPre(intPreInput),
    ]
    if (errores.length) return res.status(400).json({ error: errores[0], errores })

    const cols = Object.keys(campos)
    const vals = cols.map((c) => campos[c])
    cols.push("created_by", "updated_by")
    vals.push(u.id, u.id)

    await client.query("BEGIN")
    const ins = await client.query(
      `INSERT INTO programas_presupuestarios (${cols.join(",")})
       VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")})
       RETURNING id`,
      vals
    )
    const id = ins.rows[0].id
    await sincronizarIdentificacionGeneral(client, id, u.id)
    await sincronizarVinculacionEstrategica(client, id, extraerVinculacion(req.body), u.id)
    await sincronizarProblemaPublico(client, id, extraerProblemaPublico(req.body), u.id)
    await sincronizarArbolProblemas(client, id, arbolInput, u.id)
    await sincronizarArbolObjetivos(client, id, arbolObjInput, u.id)
    await sincronizarSeleccionAlternativas(client, id, selAltInput, u.id)
    await sincronizarDisenoPrograma(client, id, disenoInput, u.id)
    await sincronizarIntegracionPre(client, id, intPreInput, u.id)
    await guardarHijosCrud(client, id, hijos)
    await client.query("COMMIT")

    res.status(201).json(await cargarCompleto(id))
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    errorBD(res, e, "crear")
  } finally {
    client.release()
  }
}


exports.actualizar = async (req, res) => {
  const client = await pool.connect()
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    if (!puedeEscribir(u)) return res.status(403).json({ error: "Tu rol no puede editar programas presupuestarios." })

    const actual = await pool.query(
      "SELECT dependency_id, estatus FROM programas_presupuestarios WHERE id = $1",
      [req.params.id]
    )
    if (!actual.rows[0]) return res.status(404).json({ error: "Programa presupuestario no encontrado." })

    const esDependencia = ROLES_DEPENDENCIA.includes(u.rol)
    if (esDependencia && !esMisma(u, actual.rows[0].dependency_id)) {
      return res.status(403).json({ error: "Solo puedes editar programas de tu dependencia." })
    }
    if (esDependencia && actual.rows[0].estatus === "validado") {
      return res.status(409).json({ error: "El programa ya está validado; solo Planeación puede modificarlo." })
    }

    const campos = extraerCamposCrud(req.body || {})
    const hijos = extraerHijosCrud(req.body || {})

    if (esDependencia) {
      delete campos.dependency_id
      if (campos.estatus && !["borrador", "en_revision"].includes(campos.estatus)) delete campos.estatus
    }

    const arbolInput = extraerArbolProblemas(req.body)
    const arbolObjInput = extraerArbolObjetivos(req.body)
    const selAltInput = extraerSeleccionAlternativas(req.body)
    const disenoInput = extraerDisenoPrograma(req.body)
    const intPreInput = extraerIntegracionPre(req.body)
    const errores = [
      ...validarCrud(campos, hijos, false),
      ...validarArbolProblemas(arbolInput),
      ...validarArbolObjetivos(arbolObjInput),
      ...validarSeleccionAlternativas(selAltInput),
      ...validarDisenoPrograma(disenoInput),
      ...validarIntegracionPre(intPreInput),
    ]
    if (errores.length) return res.status(400).json({ error: errores[0], errores })

    const cols = Object.keys(campos)
    const sets = cols.map((c, i) => `${c} = $${i + 1}`)
    const vals = cols.map((c) => campos[c])
    sets.push(`updated_by = $${vals.length + 1}`, "updated_at = NOW()")
    vals.push(u.id)
    vals.push(req.params.id)

    await client.query("BEGIN")
    await client.query(
      `UPDATE programas_presupuestarios SET ${sets.join(", ")} WHERE id = $${vals.length}`,
      vals
    )
    await sincronizarIdentificacionGeneral(client, req.params.id, u.id)
    await sincronizarVinculacionEstrategica(client, req.params.id, extraerVinculacion(req.body), u.id)
    await sincronizarProblemaPublico(client, req.params.id, extraerProblemaPublico(req.body), u.id)
    await sincronizarArbolProblemas(client, req.params.id, arbolInput, u.id)
    await sincronizarArbolObjetivos(client, req.params.id, arbolObjInput, u.id)
    await sincronizarSeleccionAlternativas(client, req.params.id, selAltInput, u.id)
    await sincronizarDisenoPrograma(client, req.params.id, disenoInput, u.id)
    await sincronizarIntegracionPre(client, req.params.id, intPreInput, u.id)
    await guardarHijosCrud(client, req.params.id, hijos)
    await client.query("COMMIT")

    res.json(await cargarCompleto(req.params.id))
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    errorBD(res, e, "actualizar")
  } finally {
    client.release()
  }
}


exports.cambiarEstatus = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    if (!ROLES_TODAS_DEPENDENCIAS.includes(u.rol)) {
      return res.status(403).json({ error: "Solo Planeación puede cambiar el estatus." })
    }
    const estatus = String(req.body?.estatus || "")
    if (!ESTATUS.includes(estatus)) return res.status(400).json({ error: `Estatus inválido. Usa: ${ESTATUS.join(", ")}.` })

    const r = await pool.query(
      `UPDATE programas_presupuestarios SET estatus = $1, updated_by = $2, updated_at = NOW()
        WHERE id = $3 RETURNING id, estatus`,
      [estatus, u.id, req.params.id]
    )
    if (!r.rows[0]) return res.status(404).json({ error: "Programa presupuestario no encontrado." })
    await pool.query(
      `UPDATE pp_identificacion_general SET estatus = $1, updated_by = $2, updated_at = NOW()
        WHERE programa_id = $3`,
      [estatus, u.id, req.params.id]
    )
    res.json(r.rows[0])
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP] cambiarEstatus:", e)
    res.status(500).json({ error: "No se pudo cambiar el estatus." })
  }
}


exports.eliminar = async (req, res) => {
  try {
    const u = await contextoUsuario(req)
    if (!u) return res.status(401).json({ error: "Usuario no válido." })
    if (!puedeEscribir(u)) return res.status(403).json({ error: "Tu rol no puede eliminar programas presupuestarios." })

    const actual = await pool.query(
      "SELECT dependency_id, estatus FROM programas_presupuestarios WHERE id = $1",
      [req.params.id]
    )
    if (!actual.rows[0]) return res.status(404).json({ error: "Programa presupuestario no encontrado." })

    if (ROLES_DEPENDENCIA.includes(u.rol)) {
      if (!esMisma(u, actual.rows[0].dependency_id)) {
        return res.status(403).json({ error: "Solo puedes eliminar programas de tu dependencia." })
      }
      if (actual.rows[0].estatus !== "borrador") {
        return res.status(409).json({ error: "Solo se pueden eliminar programas en borrador." })
      }
    }

    await pool.query("DELETE FROM programas_presupuestarios WHERE id = $1", [req.params.id])
    res.json({ ok: true })
  } catch (e) {
    if (e.code === "22P02") return res.status(400).json({ error: "Identificador inválido." })
    console.error("[PP] eliminar:", e)
    res.status(500).json({ error: "No se pudo eliminar el programa presupuestario." })
  }
}
