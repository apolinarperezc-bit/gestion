import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'
import jwt from 'jsonwebtoken'
import { recalcularMovimientoDiario } from '@/lib/recalcularMovimientoDiario'
import { createMonthRange, createDateRange } from '@/lib/dateUtils'

const prisma = new PrismaClient()

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Token no proporcionado' }, { status: 401 })
    }

    const token = authHeader.substring(7)
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any

    if (decoded.rol !== 'Administrador') {
      return NextResponse.json({ error: 'Solo administradores' }, { status: 403 })
    }

    const { year, month, sucursalId } = await request.json()

    if (!year || !month) {
      return NextResponse.json({ error: 'year y month son requeridos' }, { status: 400 })
    }

    const { fechaInicio, fechaFin } = createMonthRange(parseInt(year), parseInt(month))

    const sucursalFilter: any = sucursalId ? { sucursalId: parseInt(sucursalId) } : {}

    // Find days that have gastos but no MovimientoDiario — create the missing records
    const gastosHuerfanos = await prisma.movimiento.findMany({
      where: {
        tipo: 'GASTO',
        fecha: { gte: fechaInicio, lte: fechaFin },
        ...sucursalFilter,
      },
      select: { fecha: true, sucursalId: true },
      distinct: ['sucursalId'],
    })

    // Collect unique (fecha, sucursalId) pairs from gastos
    const gastosDelMes = await prisma.movimiento.findMany({
      where: {
        tipo: 'GASTO',
        fecha: { gte: fechaInicio, lte: fechaFin },
        ...sucursalFilter,
      },
      select: { fecha: true, sucursalId: true },
    })

    const uniquePairs = new Map<string, { fecha: Date; sucursalId: number }>()
    for (const g of gastosDelMes) {
      const key = `${g.fecha.toISOString().split('T')[0]}_${g.sucursalId}`
      uniquePairs.set(key, { fecha: g.fecha, sucursalId: g.sucursalId })
    }

    // For each unique pair, ensure MovimientoDiario exists
    let diasCreados = 0
    for (const { fecha, sucursalId: sid } of Array.from(uniquePairs.values())) {
      const fechaStr = fecha.toISOString().split('T')[0]
      const { fechaInicio: fi, fechaFin: ff } = createDateRange(fechaStr)
      const exists = await prisma.movimientoDiario.findFirst({
        where: { sucursalId: sid, fecha: { gte: fi, lte: ff } },
      })
      if (!exists) {
        await prisma.movimientoDiario.create({
          data: {
            fecha: new Date(fechaStr + 'T00:00:00.000Z'),
            sucursalId: sid,
            ventasBrutas: 0,
            efectivo: 0,
            transferencias: 0,
            gastos: 0,
            pagoTarjeta: 0,
            depositos: 0,
            fondoInicial: 0,
            saldoDia: 0,
          },
        })
        diasCreados++
      }
    }

    // Now recalculate all MovimientoDiario for the month (including newly created ones)
    const whereClause: any = { fecha: { gte: fechaInicio, lte: fechaFin }, ...sucursalFilter }
    const movimientos = await prisma.movimientoDiario.findMany({
      where: whereClause,
      select: { id: true, fecha: true, sucursalId: true },
    })

    await Promise.all(
      movimientos.map(m => recalcularMovimientoDiario(m.fecha, m.sucursalId, prisma))
    )

    return NextResponse.json({
      mensaje: `Recalculación completada para ${movimientos.length} días${diasCreados > 0 ? ` (${diasCreados} días creados sin registro previo)` : ''}`,
      diasActualizados: movimientos.length,
      diasCreados,
    })
  } catch (error: any) {
    console.error('Error en recalcular-mes:', error)
    return NextResponse.json({ error: error?.message || 'Error interno' }, { status: 500 })
  }
}
