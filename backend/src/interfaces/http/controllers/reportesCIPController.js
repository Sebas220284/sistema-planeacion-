const pool = require("../../../database/postgres")

const formatEjeName = (str) => {
    if (!str) return str;
    const lowers = ['y', 'e', 'a', 'la'];
    return str.toLowerCase().split(' ').map((word, index) => {
        if (index > 0 && lowers.includes(word)) {
            return word;
        }
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
};


const fmt = (n) =>
  Number(n || 0).toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

exports.reporte1 = async (req, res) => {
  try {
    const { estado, anio } = req.query;

    let c_where = "WHERE 1=1";
    let d_where = "WHERE 1=1";
    const params = [];

    if (req.query.user_id) {
      const userRes = await pool.query(`
        SELECT r.name AS rol
        FROM users u
        LEFT JOIN roles r ON u.role_id = r.id
        WHERE u.id = $1
      `, [req.query.user_id]);

      if (
        userRes.rows.length > 0 &&
        userRes.rows[0].rol === 'inversion_publica'
      ) {
        params.push(req.query.user_id);
        
        c_where += ` AND c.dependency_id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})`;
        
        d_where += ` AND (
            d.id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})
            OR COALESCE(da.grupo_id, d.id) IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})
            OR d.id IN (
                SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length}
            )
        )`;
      }
    }

    if (estado && estado !== 'todos') {
      if (String(estado).toLowerCase() === 'proyeccion') {
        c_where += ` AND c.estado IN ('aprobado', 'enviado', 'rechazado')`;
      } else {
        params.push(estado);
        c_where += ` AND c.estado = $${params.length}`;
      }
    }

    if (anio && anio !== 'todos') {
      params.push(Number(anio));
      c_where += ` AND c.anio = $${params.length}`;
    }

    const r = await pool.query(`
      SELECT
        COALESCE(da.grupo_id, d.id) AS dependency_id,
        COALESCE(gd.name, d.name) AS dependencia_nombre,
        COALESCE(gd.titular, d.titular) AS titular,
        COUNT(c.id)::int AS total_proyectos,
        COUNT(c.id) FILTER (WHERE c.estado = 'borrador')::int AS proyectos_borrador,
        COUNT(c.id) FILTER (WHERE c.estado = 'enviado')::int AS proyectos_enviados,
        COUNT(c.id) FILTER (WHERE c.estado = 'aprobado')::int AS proyectos_aprobados,
        COUNT(c.id) FILTER (WHERE c.estado = 'rechazado')::int AS proyectos_rechazados,
        COALESCE(SUM(c.costo_total), 0) AS monto_total,
        COALESCE(SUM(c.costo_total) FILTER (WHERE c.estado = 'aprobado'), 0) AS monto_aprobado,
        COALESCE(SUM(c.costo_total) FILTER (WHERE c.estado = 'enviado'), 0) AS monto_en_revision,
        COALESCE(SUM(c.costo_total) FILTER (WHERE c.estado = 'borrador'), 0) AS monto_borrador,
        COUNT(c.id) FILTER (WHERE c.pdf_habilitado = TRUE)::int AS con_pdf,
        MAX(c.created_at) AS ultima_cip,
        EXTRACT(YEAR FROM MAX(c.created_at))::int AS anio
      FROM dependencies d
      LEFT JOIN dep_agrupaciones da ON da.dependency_id = d.id
      LEFT JOIN dependencies gd ON gd.id = da.grupo_id
      LEFT JOIN (
          SELECT * FROM cip_proyectos c ${c_where}
      ) c ON c.dependency_id = d.id
      ${d_where}
      GROUP BY
        COALESCE(da.grupo_id, d.id),
        COALESCE(gd.name, d.name),
        COALESCE(gd.titular, d.titular)
      ORDER BY
        SUM(c.costo_total) DESC NULLS LAST,
        COALESCE(gd.name, d.name) ASC
    `, params);

    const totales = await pool.query(`
      SELECT
        COUNT(DISTINCT COALESCE(da.grupo_id, d.id))::int AS total_dependencias,
        COUNT(c.id)::int AS total_proyectos,
        COALESCE(SUM(c.costo_total), 0) AS gran_total,
        COALESCE(SUM(c.costo_total) FILTER (WHERE c.estado = 'aprobado'), 0) AS total_aprobado,
        COALESCE(SUM(c.costo_total) FILTER (WHERE c.estado = 'enviado'), 0) AS total_en_revision,
        COALESCE(SUM(c.costo_total) FILTER (WHERE c.estado = 'borrador'), 0) AS total_borrador,
        COUNT(c.id) FILTER (WHERE c.estado = 'aprobado')::int AS num_aprobados,
        COUNT(c.id) FILTER (WHERE c.estado = 'enviado')::int AS num_enviados,
        COUNT(c.id) FILTER (WHERE c.estado = 'borrador')::int AS num_borradores
      FROM dependencies d
      LEFT JOIN dep_agrupaciones da ON da.dependency_id = d.id
      LEFT JOIN dependencies gd ON gd.id = da.grupo_id
      LEFT JOIN (
          SELECT * FROM cip_proyectos c ${c_where}
      ) c ON c.dependency_id = d.id
      ${d_where}
    `, params);

    res.json({
      reporte: "Resumen de CIPs por Dependencia",
      generado: new Date().toISOString(),
      filtros: {
        estado: estado || "todos",
        anio: anio || "todos"
      },
      dependencias: r.rows,
      totales: totales.rows[0]
    });

  } catch (e) {
    console.error("Error reporte 1 CIP:", e);
    res.status(500).json({ error: e.message });
  }
}

exports.getAnios = async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT DISTINCT anio
      FROM cip_proyectos
      ORDER BY anio DESC
    `)
    res.json(r.rows.map(x => x.anio))
  } catch(e) { res.status(500).json({ error: e.message }) }
}


exports.reporteLineasAccion = async (req, res) => {
    try {
      const { anio, estado, user_id } = req.query;
    
    let cipWhere = "1=1";
    const params = [];
      let userFilter = "";
      if (user_id) {
        const userRes = await pool.query(`SELECT r.name AS rol FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = $1`, [user_id]);
        if (userRes.rows.length > 0 && userRes.rows[0].rol === 'inversion_publica') {
          params.push(user_id);
          userFilter = ` AND d.id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})`;
          cipWhere += ` AND c.dependency_id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})`;
        }
      }
    
    if (estado && estado !== 'todos') {
      if (String(estado).toLowerCase() === 'proyeccion') {
        cipWhere += ` AND c.estado IN ('aprobado', 'enviado', 'rechazado')`;
      } else {
        params.push(estado);
        cipWhere += ` AND c.estado = $${params.length}`;
      }
    }
    
    if (anio && anio !== 'todos') {
      params.push(Number(anio));
      cipWhere += ` AND c.anio = $${params.length}`;
    }

    const query = `
      SELECT 
          d.name AS dependencia_nombre,
          d.abreviatura AS dependencia_abreviatura,
          COALESCE(pt_agg.total_lineas, 0)::int AS total_lineas,
          COALESCE(c_agg.total_proyectos, 0)::int AS total_proyectos
      FROM dependencies d
      LEFT JOIN (
          SELECT dependency_id, COUNT(id) AS total_lineas
          FROM planning_templates
          WHERE ejercicio = (SELECT MAX(ejercicio) FROM planning_templates)
          GROUP BY dependency_id
      ) pt_agg ON pt_agg.dependency_id = d.id
      LEFT JOIN (
          SELECT dependency_id, COUNT(id) AS total_proyectos
          FROM cip_proyectos c
          WHERE ${cipWhere}
          GROUP BY dependency_id
      ) c_agg ON c_agg.dependency_id = d.id
      WHERE d.id NOT IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e') ${userFilter}
      ORDER BY pt_agg.total_lineas DESC NULLS LAST;
    `;
    const r = await pool.query(query, params);
    res.json(r.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
};

exports.reporte2 = async (req, res) => {
    try {
      const { estado, anio, dep_id, user_id, agrupado = "false" } = req.query

    let where   = "WHERE costo_total > 0"
    const params = []

    if (user_id) {
      const userRes = await pool.query(`
        SELECT r.name AS rol
        FROM users u
        LEFT JOIN roles r ON u.role_id = r.id
        WHERE u.id = $1
      `, [user_id]);

      if (userRes.rows.length > 0 && userRes.rows[0].rol === 'inversion_publica') {
        params.push(user_id);
        where += ` AND dependency_id IN (
            SELECT dependency_id
            FROM user_dependencias_asignadas
            WHERE user_id = $${params.length}
        )`;
      }
    }

    if (estado && estado !== 'todos') {
      if (String(estado).toLowerCase() === 'proyeccion') {
        where += ` AND estado IN ('aprobado', 'enviado', 'rechazado')`
      } else {
        params.push(estado)
        where += ` AND estado = $${params.length}`
      }
    }
    if (anio) {
      params.push(Number(anio))
      where += ` AND anio = $${params.length}`
    }
    if (dep_id) {
      params.push(dep_id)
      where += ` AND dependency_id = $${params.length}`
    }

    const detalle = await pool.query(`
      WITH cal_agg AS (
        SELECT 
          proyecto_id,
          SUM(COALESCE(enero,0) + COALESCE(febrero,0) + COALESCE(marzo,0)) AS monto_t1,
          SUM(COALESCE(abril,0) + COALESCE(mayo,0) + COALESCE(junio,0)) AS monto_t2,
          SUM(COALESCE(julio,0) + COALESCE(agosto,0) + COALESCE(septiembre,0)) AS monto_t3,
          SUM(COALESCE(octubre,0) + COALESCE(noviembre,0) + COALESCE(diciembre,0)) AS monto_t4
        FROM cip_calendario
        GROUP BY proyecto_id
      )
      SELECT 
        c.id AS cip_id,
        c.nombre_proyecto,
        c.dependency_id,
        COALESCE(da.grupo_id, c.dependency_id) AS grouped_dependency_id,
        c.pmd_eje,
        c.pmd_lineas_accion,
        c.tipo_nuevo, c.tipo_continuidad, c.tipo_ampliacion, c.tipo_rehabilitacion, c.tipo_mantenimiento, c.tipo_equipamiento,
        c.costo_total,
        c.fuente_financiamiento_1,
        COALESCE(cf.descripcion, c.fuente_financiamiento_1) AS fuente_financiamiento_nombre,
        COALESCE(cal.monto_t1, 0) AS monto_t1,
        COALESCE(cal.monto_t2, 0) AS monto_t2,
        COALESCE(cal.monto_t3, 0) AS monto_t3,
        COALESCE(cal.monto_t4, 0) AS monto_t4
      FROM cip_proyectos c
      LEFT JOIN dep_agrupaciones da ON da.dependency_id = c.dependency_id
      LEFT JOIN cal_agg cal ON cal.proyecto_id = c.id
      LEFT JOIN cat_fuentes_financiamiento cf ON cf.clave = c.fuente_financiamiento_1
      ${where.replace(/dependency_id/g, 'c.dependency_id').replace(/\bestado\b/g, 'c.estado').replace(/\banio\b/g, 'c.anio').replace(/costo_total/g, 'c.costo_total')}
      ORDER BY c.nombre_proyecto
    `, params)

    let resumenWhere = "WHERE monto_total > 0"
    const resumenParams = []
    if (anio) {
      resumenParams.push(Number(anio))
      resumenWhere += ` AND anio = $${resumenParams.length}`
    }
    if (dep_id) {
      resumenParams.push(dep_id)
      resumenWhere += ` AND dependency_id = $${resumenParams.length}`
    }

    
      // ---- NEW QUERY FOR REPORTE 2 ----
      let cipWhere = "1=1";
      const calParams = [];
        let userFilter = "";
        if (user_id) {
          const userRes = await pool.query(`SELECT r.name AS rol FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = $1`, [user_id]);
          if (userRes.rows.length > 0 && userRes.rows[0].rol === 'inversion_publica') {
            calParams.push(user_id);
            userFilter = ` AND d.id IN (
                SELECT 
                    CASE 
                        WHEN dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e') THEN '11111111-1111-1111-1111-111111111101'::uuid
                        ELSE dependency_id
                    END
                FROM user_dependencias_asignadas 
                WHERE user_id = $${calParams.length}
            )`;
            cipWhere += ` AND c.dependency_id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${calParams.length})`;
          }
        }
      if (estado && estado !== 'todos') {
        if (String(estado).toLowerCase() === 'proyeccion') {
          cipWhere += ` AND c.estado IN ('aprobado', 'enviado', 'rechazado')`;
        } else {
          calParams.push(estado);
          cipWhere += ` AND c.estado = $${calParams.length}`;
        }
      }
      if (anio && anio !== 'todos') {
        calParams.push(Number(anio));
        cipWhere += ` AND c.anio = $${calParams.length}`;
      }

      const resumenQuery = `
        SELECT 
            d.id,
            d.name AS dependencia,
            COALESCE(
                (
                    SELECT plan_municipal 
                    FROM cip_proyectos p
                    WHERE (p.dependency_id = d.id OR (d.id = '11111111-1111-1111-1111-111111111101' AND p.dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e')))
                    GROUP BY p.plan_municipal 
                    ORDER BY COUNT(p.id) DESC 
                    LIMIT 1
                ),
                (
                    SELECT pmd_eje 
                    FROM planning_templates t
                    WHERE (t.dependency_id = d.id OR (d.id = '11111111-1111-1111-1111-111111111101' AND t.dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e')))
                    GROUP BY t.pmd_eje 
                    ORDER BY COUNT(t.id) DESC 
                    LIMIT 1
                )
            ) AS eje,
            COALESCE(pt_agg.total_lineas, 0)::int AS lineas_accion,
            COALESCE(c_agg.total_proyectos, 0)::int AS num_proy,
            COALESCE(c_agg.total_monto, 0) AS monto_total,
            COALESCE(cal_agg.t1, 0) AS t1,
            COALESCE(cal_agg.t2, 0) AS t2,
            COALESCE(cal_agg.t3, 0) AS t3,
            COALESCE(cal_agg.t4, 0) AS t4
        FROM dependencies d
        LEFT JOIN (
            SELECT 
                CASE 
                    WHEN c.dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e') THEN '11111111-1111-1111-1111-111111111101'::uuid
                    ELSE c.dependency_id
                END as dep_id,
                COUNT(DISTINCT linea) AS total_lineas
            FROM cip_proyectos c
            LEFT JOIN LATERAL jsonb_array_elements_text(
                CASE 
                    WHEN jsonb_typeof(c.pmd_lineas_accion) = 'array' THEN c.pmd_lineas_accion 
                    ELSE '[]'::jsonb 
                END
            ) AS linea ON true
            WHERE ${cipWhere}
            GROUP BY dep_id
        ) pt_agg ON pt_agg.dep_id = d.id
        LEFT JOIN (
            SELECT 
                CASE 
                    WHEN dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e') THEN '11111111-1111-1111-1111-111111111101'::uuid
                    ELSE dependency_id
                END as dep_id,
                COUNT(id) AS total_proyectos, 
                SUM(costo_total) AS total_monto
            FROM cip_proyectos c
            WHERE ${cipWhere}
            GROUP BY dep_id
        ) c_agg ON c_agg.dep_id = d.id
        LEFT JOIN (
            SELECT 
                CASE 
                    WHEN c.dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e') THEN '11111111-1111-1111-1111-111111111101'::uuid
                    ELSE c.dependency_id
                END as dep_id,
                SUM(COALESCE(cal.enero,0) + COALESCE(cal.febrero,0) + COALESCE(cal.marzo,0)) AS t1,
                SUM(COALESCE(cal.abril,0) + COALESCE(cal.mayo,0) + COALESCE(cal.junio,0)) AS t2,
                SUM(COALESCE(cal.julio,0) + COALESCE(cal.agosto,0) + COALESCE(cal.septiembre,0)) AS t3,
                SUM(COALESCE(cal.octubre,0) + COALESCE(cal.noviembre,0) + COALESCE(cal.diciembre,0)) AS t4
            FROM cip_calendario cal
            JOIN cip_proyectos c ON cal.proyecto_id = c.id
            WHERE ${cipWhere}
            GROUP BY dep_id
        ) cal_agg ON cal_agg.dep_id = d.id
        WHERE d.id NOT IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e') ${userFilter}
        ORDER BY 
            SUBSTRING(
                COALESCE(
                    (
                        SELECT plan_municipal 
                        FROM cip_proyectos p
                        WHERE (p.dependency_id = d.id OR (d.id = '11111111-1111-1111-1111-111111111101' AND p.dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e')))
                        GROUP BY p.plan_municipal 
                        ORDER BY COUNT(p.id) DESC 
                        LIMIT 1
                    ),
                    (
                        SELECT pmd_eje 
                        FROM planning_templates t
                        WHERE (t.dependency_id = d.id OR (d.id = '11111111-1111-1111-1111-111111111101' AND t.dependency_id IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e')))
                        GROUP BY t.pmd_eje 
                        ORDER BY COUNT(t.id) DESC 
                        LIMIT 1
                    )
                ) FROM '^[0-9]+'
            )::int ASC NULLS LAST, 
            pt_agg.total_lineas DESC NULLS LAST;
      `;
      const resumen = await pool.query(resumenQuery, calParams);


    const totales = await pool.query(`
      SELECT
        COUNT(*)::int          AS total_cips,
        SUM(costo_total)       AS gran_total,
        SUM(monto_t1)          AS gran_total_t1,
        SUM(monto_t2)          AS gran_total_t2,
        SUM(monto_t3)          AS gran_total_t3,
        SUM(monto_t4)          AS gran_total_t4,
        COUNT(DISTINCT dependency_id)::int AS total_dependencias
      FROM v_reporte_cip_trimestres
      ${where}
    `, params)

    
    detalle.rows = detalle.rows.map(row => {
      if (row.eje) row.eje = formatEjeName(row.eje);
      return row;
    });
    resumen.rows = resumen.rows.map(row => {
      if (row.eje) row.eje = formatEjeName(row.eje);
      return row;
    });
    res.json({
      reporte:    "CIPs con Montos por Trimestre",
      generado:   new Date().toISOString(),
      filtros:    { estado: estado||"todos", anio: anio||"todos", dep_id: dep_id||"todas" },
      proyectos:  detalle.rows,
      por_dependencia: resumen.rows,
      totales:    totales.rows[0]
    })
  } catch(e) {
    console.error("Error reporte 2 CIP:", e)
    res.status(500).json({ error: e.message })
  }
}
exports.reportePorEje = async (req, res) => {
  try {
    const { estado, anio } = req.query
    let where = "WHERE 1=1"
    const params = []
    const pool = require("../../../database/postgres") // Ensure pool is accessible

    if (req.query.user_id) {
      const userRes = await pool.query(`
        SELECT r.name as rol 
        FROM users u 
        LEFT JOIN roles r ON u.role_id = r.id 
        WHERE u.id = $1
      `, [req.query.user_id]);
      if (userRes.rows.length > 0 && userRes.rows[0].rol === 'inversion_publica') {
        params.push(req.query.user_id)
        where += ` AND c.dependency_id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})`
      }
    }

    if (estado && estado !== 'todos') {
      if (String(estado).toLowerCase() === 'proyeccion') {
        where += ` AND c.estado IN ('aprobado', 'enviado', 'rechazado')`
      } else {
        params.push(estado)
        where += ` AND c.estado = $${params.length}`
      }
    }
    if (anio) {
      params.push(Number(anio))
      where += ` AND c.anio = $${params.length}`
    }

    const r = await pool.query(`
      SELECT
        COALESCE(c.plan_municipal, 'Sin Eje Asignado') AS eje,
        COALESCE(gd.name, d.name)               AS dependencia_nombre,
        COUNT(c.id)::int                        AS total_proyectos,
        COALESCE(SUM(c.costo_total), 0)         AS monto_total
      FROM cip_proyectos c
      LEFT JOIN dependencies d ON d.id = c.dependency_id
      LEFT JOIN dep_agrupaciones da ON da.dependency_id = c.dependency_id
      LEFT JOIN dependencies gd ON gd.id = da.grupo_id
      ${where}
      GROUP BY COALESCE(c.plan_municipal, 'Sin Eje Asignado'), COALESCE(gd.name, d.name)
      ORDER BY SUM(c.costo_total) DESC
    `, params)

    const totales = await pool.query(`
      SELECT
        COUNT(c.id)::int                        AS total_proyectos,
        COALESCE(SUM(c.costo_total), 0)         AS gran_total
      FROM cip_proyectos c
      ${where}
    `, params)

    
    r.rows = r.rows.map(row => {
      if (row.eje) row.eje = formatEjeName(row.eje);
      return row;
    });
    res.json({
      reporte: "Resumen de CIPs por Eje PMD",
      generado: new Date().toISOString(),
      filtros: { estado: estado || "todos", anio: anio || "todos" },
      ejes: r.rows,
      totales: totales.rows[0]
    })
  } catch(e) {
    console.error("Error reporte Eje CIP:", e)
    res.status(500).json({ error: e.message })
  }
}

exports.reportePorPrograma = async (req, res) => {
  try {
    const { anio, estado } = req.query;
    let params = [];
    let pWhere = "1=1";
    
    let paramCount = 1;
    if (anio && String(anio).toLowerCase() !== 'todos') {
      pWhere += ` AND p.anio = $${paramCount}`;
      params.push(Number(anio));
      paramCount++;
    }
    if (estado && String(estado).toLowerCase() !== 'todos') {
      if (String(estado).toLowerCase() === 'proyeccion') {
        pWhere += ` AND p.estado IN ('aprobado', 'enviado', 'rechazado')`;
      } else {
        pWhere += ` AND p.estado = $${paramCount}`;
        params.push(estado);
        paramCount++;
      }
    }

    const query = `
      SELECT 
        cp.clave AS programa_clave,
        cp.descripcion AS programa_desc,
        p.id AS proyecto_id,
        p.nombre_proyecto,
        p.costo_total,
        p.estado,
        p.pmd_eje,
        p.pmd_lineas_accion,
        f1.descripcion AS fuente1_desc,
        f2.descripcion AS fuente2_desc,
        p.tipo_nuevo, p.tipo_continuidad, p.tipo_ampliacion, p.tipo_rehabilitacion, p.tipo_mantenimiento, p.tipo_construccion, p.tipo_equipamiento, p.tipo_instalacion,
        (SELECT COALESCE(SUM(c.enero + c.febrero + c.marzo), 0) FROM cip_calendario c WHERE c.proyecto_id = p.id) AS t1,
        (SELECT COALESCE(SUM(c.abril + c.mayo + c.junio), 0) FROM cip_calendario c WHERE c.proyecto_id = p.id) AS t2,
        (SELECT COALESCE(SUM(c.julio + c.agosto + c.septiembre), 0) FROM cip_calendario c WHERE c.proyecto_id = p.id) AS t3,
        (SELECT COALESCE(SUM(c.octubre + c.noviembre + c.diciembre), 0) FROM cip_calendario c WHERE c.proyecto_id = p.id) AS t4
      FROM cat_programas cp
      LEFT JOIN cip_proyectos p ON p.clave_programa = cp.clave AND ${pWhere}
      LEFT JOIN cat_fuentes_financiamiento f1 ON f1.clave = p.fuente_financiamiento_1
      LEFT JOIN cat_fuentes_financiamiento f2 ON f2.clave = p.fuente_financiamiento_2
      ORDER BY cp.clave, p.nombre_proyecto
    `;
    const pool = require("../../../database/postgres");
    const r = await pool.query(query, params);
    
    // Grouping manually to guarantee all programs are returned properly
    const programas = {};
    for (const row of r.rows) {
      if (!programas[row.programa_clave]) {
        programas[row.programa_clave] = {
          clave: row.programa_clave,
          descripcion: row.programa_desc,
          proyectos: []
        };
      }
      if (row.proyecto_id) {
        
        let fuentes = [];
        if (row.fuente1_desc) fuentes.push(row.fuente1_desc);
        if (row.fuente2_desc) fuentes.push(row.fuente2_desc);
        
        let tipos = [];
        if (row.tipo_nuevo) tipos.push("Nuevo");
        if (row.tipo_continuidad) tipos.push("Continuidad");
        if (row.tipo_ampliacion) tipos.push("Ampliación");
        if (row.tipo_rehabilitacion) tipos.push("Rehabilitación");
        if (row.tipo_mantenimiento) tipos.push("Mantenimiento");
        if (row.tipo_construccion) tipos.push("Construcción");
        if (row.tipo_equipamiento) tipos.push("Equipamiento");
        if (row.tipo_instalacion) tipos.push("Instalación");

        programas[row.programa_clave].proyectos.push({
          id: row.proyecto_id,
          nombre: row.nombre_proyecto,
          costo_total: row.costo_total,
          estado: row.estado,
          fuente: fuentes.join(', '),
          tipo: tipos.join(', '),
          t1: row.t1,
          t2: row.t2,
          t3: row.t3,
          t4: row.t4,
          pmd_eje: row.pmd_eje,
          pmd_lineas_accion: row.pmd_lineas_accion
        });

      }
    }
    
    res.json(Object.values(programas));
  } catch (e) {
    console.error("Error en reportePorPrograma", e);
    res.status(500).json({ error: e.message });
  }
};

const parseLineasCip = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || "").trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return [];
    if (s.startsWith("[")) {
      try {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) {
          return parsed.map((x) => String(x || "").trim()).filter(Boolean);
        }
      } catch (e) {}
    }
    if (s.startsWith("{") && s.endsWith("}")) {
      const inner = s.slice(1, -1).trim();
      if (!inner) return [];
      return inner
        .split('","')
        .map((item) => item.replace(/^"|"$/g, "").trim())
        .filter(Boolean);
    }
    return [s];
  }
  return [];
};

const normLinea = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const codigoLinea = (s) => {
  const m = String(s || "").match(/\b\d+(?:\.\d+){2,}\b/);
  return m ? m[0] : null;
};

exports.reporteProyectosActividades = async (req, res) => {
  try {
    const { anio, estado, user_id } = req.query;
    const params = [];
    let cWhere = "WHERE 1=1";
    let depFilter = "";

    if (user_id) {
      const userRes = await pool.query(
        `SELECT r.name AS rol FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
        [user_id]
      );
      if (userRes.rows.length > 0 && userRes.rows[0].rol === "inversion_publica") {
        params.push(user_id);
        const idx = params.length;
        cWhere += ` AND c.dependency_id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${idx})`;
        depFilter = ` AND (
          d.id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${idx})
          OR COALESCE(da.grupo_id, d.id) IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${idx})
        )`;
      }
    }

    if (estado && String(estado).toLowerCase() !== "todos") {
      if (String(estado).toLowerCase() === "proyeccion") {
        cWhere += ` AND c.estado IN ('aprobado', 'enviado', 'rechazado')`;
      } else {
        params.push(estado);
        cWhere += ` AND c.estado = $${params.length}`;
      }
    }

    if (anio && String(anio).toLowerCase() !== "todos") {
      params.push(Number(anio));
      cWhere += ` AND c.anio = $${params.length}`;
    }

    const depParams = user_id && depFilter ? [user_id] : [];

    const [depsRes, cipsRes, lineasRes] = await Promise.all([
      pool.query(
        `SELECT DISTINCT
           COALESCE(da.grupo_id, d.id) AS dependency_id,
           COALESCE(gd.name, d.name) AS dependencia_nombre
         FROM dependencies d
         LEFT JOIN dep_agrupaciones da ON da.dependency_id = d.id
         LEFT JOIN dependencies gd ON gd.id = da.grupo_id
         WHERE d.id NOT IN ('ec6cf929-712e-44de-99fa-316043716114', '768ac9b7-b895-4a0c-b00f-462114fbc82e')
         ${depFilter}
         ORDER BY COALESCE(gd.name, d.name) ASC`,
        depParams
      ),
      pool.query(
        `SELECT
           c.id,
           c.folio,
           c.nombre_proyecto,
           c.costo_total,
           c.estado,
           c.anio,
           c.pmd_eje,
           c.pmd_estrategia,
           c.pmd_lineas_accion,
           COALESCE(da.grupo_id, c.dependency_id) AS dependency_id,
           COALESCE(gd.name, d.name) AS dependencia_nombre
         FROM cip_proyectos c
         LEFT JOIN dependencies d ON d.id = c.dependency_id
         LEFT JOIN dep_agrupaciones da ON da.dependency_id = c.dependency_id
         LEFT JOIN dependencies gd ON gd.id = da.grupo_id
         ${cWhere}
         ORDER BY COALESCE(gd.name, d.name) ASC, c.nombre_proyecto ASC`,
        params
      ),
      pool.query(
        `SELECT
           pt.id,
           COALESCE(da.grupo_id, pt.dependency_id) AS dependency_id,
           COALESCE(gd.name, d.name) AS dependencia_nombre,
           TRIM(pt.lineas_accion) AS linea_accion,
           pt.pmd_eje,
           pt.pmd_estrategia,
           pt.ejercicio
         FROM planning_templates pt
         LEFT JOIN dependencies d ON d.id = pt.dependency_id
         LEFT JOIN dep_agrupaciones da ON da.dependency_id = pt.dependency_id
         LEFT JOIN dependencies gd ON gd.id = da.grupo_id
         WHERE COALESCE(TRIM(pt.lineas_accion), '') <> ''
           AND (
             pt.ejercicio = (SELECT MAX(ejercicio) FROM planning_templates)
             OR pt.ejercicio IS NULL
           )
         ORDER BY COALESCE(gd.name, d.name) ASC, TRIM(pt.lineas_accion) ASC`
      ),
    ]);

    const depMap = new Map();
    const ensureDep = (id, nombre) => {
      const key = String(id || nombre || "sin_dep");
      if (!depMap.has(key)) {
        depMap.set(key, {
          dependency_id: id || null,
          dependencia_nombre: nombre || "Dependencia sin nombre",
          proyectos: [],
          _todasLineas: [],
        });
      }
      return depMap.get(key);
    };

    for (const d of depsRes.rows) {
      ensureDep(d.dependency_id, d.dependencia_nombre);
    }

    for (const c of cipsRes.rows) {
      const dep = ensureDep(c.dependency_id, c.dependencia_nombre);
      const lineasRelacionadas = parseLineasCip(c.pmd_lineas_accion);
      dep.proyectos.push({
        id: c.id,
        folio: c.folio || null,
        nombre_proyecto: c.nombre_proyecto || "Proyecto sin nombre",
        costo_total: Number(c.costo_total || 0),
        estado: c.estado || null,
        anio: c.anio || null,
        pmd_eje: c.pmd_eje || null,
        pmd_estrategia: c.pmd_estrategia || null,
        lineas_relacionadas: lineasRelacionadas,
      });
    }

    const allowedDepIds = new Set(depsRes.rows.map((d) => String(d.dependency_id)));
    for (const l of lineasRes.rows) {
      if (user_id && depFilter && !allowedDepIds.has(String(l.dependency_id))) {
        continue;
      }
      const dep = ensureDep(l.dependency_id, l.dependencia_nombre);
      dep._todasLineas.push(l.linea_accion);
    }

    const resultado = [];
    for (const dep of depMap.values()) {
      const usedNorms = new Set();
      const usedCodes = new Set();

      for (const p of dep.proyectos) {
        for (const lin of p.lineas_relacionadas) {
          const n = normLinea(lin);
          if (n) usedNorms.add(n);
          const cod = codigoLinea(lin);
          if (cod) usedCodes.add(cod);
        }
      }

      const seenTemplateNorms = new Set();
      const gastoCorriente = [];
      for (const lin of dep._todasLineas) {
        const n = normLinea(lin);
        if (!n || seenTemplateNorms.has(n)) continue;
        seenTemplateNorms.add(n);

        const cod = codigoLinea(lin);
        let estaRelacionada = usedNorms.has(n) || (cod && usedCodes.has(cod));
        if (!estaRelacionada && n.length > 15) {
          for (const u of usedNorms) {
            if (u.length > 15 && (u.includes(n) || n.includes(u))) {
              estaRelacionada = true;
              break;
            }
          }
        }

        if (!estaRelacionada) {
          gastoCorriente.push(lin);
        }
      }

      if (dep.proyectos.length > 0 || gastoCorriente.length > 0) {
        resultado.push({
          dependency_id: dep.dependency_id,
          dependencia_nombre: dep.dependencia_nombre,
          total_proyectos: dep.proyectos.length,
          total_lineas_cip: usedNorms.size,
          total_gasto_corriente: gastoCorriente.length,
          proyectos: dep.proyectos,
          gasto_corriente: gastoCorriente,
        });
      }
    }

    resultado.sort((a, b) =>
      String(a.dependencia_nombre || "").localeCompare(String(b.dependencia_nombre || ""), "es")
    );

    res.json({
      reporte: "Relación de Proyectos CIP y Actividades (Gasto Corriente)",
      generado: new Date().toISOString(),
      filtros: {
        anio: anio || "todos",
        estado: estado || "todos",
      },
      dependencias: resultado,
    });
  } catch (e) {
    console.error("Error en reporteProyectosActividades:", e);
    res.status(500).json({ error: e.message });
  }
};

exports.reporteProgramasPartidas = async (req, res) => {
  try {
    const { anio, estado, user_id } = req.query;
    const params = [];
    let cWhere = "WHERE 1=1";

    if (user_id) {
      const userRes = await pool.query(
        `SELECT r.name AS rol FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
        [user_id]
      );
      if (userRes.rows.length > 0 && userRes.rows[0].rol === "inversion_publica") {
        params.push(user_id);
        cWhere += ` AND p.dependency_id IN (SELECT dependency_id FROM user_dependencias_asignadas WHERE user_id = $${params.length})`;
      }
    }

    if (anio && String(anio).toLowerCase() !== "todos") {
      params.push(Number(anio));
      cWhere += ` AND p.anio = $${params.length}`;
    }

    if (estado && String(estado).toLowerCase() !== "todos") {
      if (String(estado).toLowerCase() === "proyeccion") {
        cWhere += ` AND p.estado IN ('aprobado', 'enviado', 'rechazado')`;
      } else {
        params.push(estado);
        cWhere += ` AND p.estado = $${params.length}`;
      }
    }

    const [catPartidasRes, rowsRes] = await Promise.all([
      pool.query(`SELECT clave, descripcion FROM cat_partidas ORDER BY clave`),
      pool.query(
        `SELECT
           p.id AS proyecto_id,
           p.folio,
           p.nombre_proyecto,
           p.anio,
           p.estado,
           ROUND(COALESCE(p.costo_total, 0)::numeric, 2) AS costo_total,
           COALESCE(p.clave_programa, '') AS programa_clave,
           COALESCE(cp.descripcion, 'Sin Programa Asignado') AS programa_desc,
           COALESCE(da.grupo_id, p.dependency_id) AS dependency_id,
           COALESCE(gd.name, d.name, 'Dependencia sin nombre') AS dependencia_nombre,
           dp.id AS desglose_id,
           dp.partida_clave,
           COALESCE(dp.partida_desc, cpart.descripcion, dp.descripcion, '') AS partida_desc,
           dp.grupo_nombre,
           dp.descripcion AS concepto_desc,
           ROUND(COALESCE(dp.importe_sin_iva, 0)::numeric, 2) AS importe_sin_iva,
           ROUND(COALESCE(dp.importe_con_iva, 0)::numeric, 2) AS importe_con_iva
         FROM cip_proyectos p
         LEFT JOIN cat_programas cp ON cp.clave = p.clave_programa
         LEFT JOIN dependencies d ON d.id = p.dependency_id
         LEFT JOIN dep_agrupaciones da ON da.dependency_id = p.dependency_id
         LEFT JOIN dependencies gd ON gd.id = da.grupo_id
         LEFT JOIN cip_desglose_presupuesto dp ON dp.proyecto_id = p.id
         LEFT JOIN cat_partidas cpart ON cpart.clave = dp.partida_clave
         ${cWhere}
         ORDER BY COALESCE(p.clave_programa, 'ZZZ'), COALESCE(gd.name, d.name), p.nombre_proyecto, dp.partida_clave, dp.orden`,
        params
      ),
    ]);

    const proyectosMap = new Map();
    for (const row of rowsRes.rows) {
      if (!proyectosMap.has(row.proyecto_id)) {
        proyectosMap.set(row.proyecto_id, {
          id: row.proyecto_id,
          folio: row.folio || "",
          nombre_proyecto: row.nombre_proyecto || "Proyecto sin nombre",
          anio: row.anio,
          estado: row.estado || "",
          costo_total: Number(row.costo_total || 0),
          programa_clave: row.programa_clave || "SIN-PROG",
          programa_desc: row.programa_desc || "Sin Programa Asignado",
          dependency_id: row.dependency_id,
          dependencia_nombre: row.dependencia_nombre,
          partidas: [],
        });
      }

      if (row.desglose_id) {
        proyectosMap.get(row.proyecto_id).partidas.push({
          id: row.desglose_id,
          partida_clave: row.partida_clave || "",
          partida_desc: row.partida_desc || "",
          grupo_nombre: row.grupo_nombre || "",
          descripcion: row.concepto_desc || "",
          importe_sin_iva: Number(row.importe_sin_iva || 0),
          importe_con_iva: Number(row.importe_con_iva || 0),
        });
      }
    }

    res.json({
      reporte: "Programas Presupuestarios por Capítulo y Partida",
      generado: new Date().toISOString(),
      filtros: {
        anio: anio || "todos",
        estado: estado || "todos",
      },
      catalogo_partidas: catPartidasRes.rows,
      proyectos: Array.from(proyectosMap.values()),
    });
  } catch (e) {
    console.error("Error en reporteProgramasPartidas:", e);
    res.status(500).json({ error: e.message });
  }
};
