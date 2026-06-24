'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PedidoEspecial, AuthUser } from '@/types/database'
import UploadThingComponent from '@/components/UploadThing'
import PedidoHistorial from '@/components/PedidoHistorial'
import { formatNumberMX } from '@/lib/formatters'

export default function PedidosEspecialesPage() {
  const formatMoney = (value: number) =>
    formatNumberMX(value, { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  const [user, setUser] = useState<AuthUser | null>(null)
  const [sucursalesDisponibles, setSucursalesDisponibles] = useState<{ id: number; nombre: string }[]>([])
  const [sucursalFiltro, setSucursalFiltro] = useState('')
  const [pedidos, setPedidos] = useState<PedidoEspecial[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [showDeliveryModal, setShowDeliveryModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDetailsModal, setShowDetailsModal] = useState(false)
  const [showHistorialModal, setShowHistorialModal] = useState(false)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [showNotificationModal, setShowNotificationModal] = useState(false)
  const [modalMessage, setModalMessage] = useState('')
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null)
  const [selectedPedido, setSelectedPedido] = useState<PedidoEspecial | null>(null)
  const [pedidoHistorial, setPedidoHistorial] = useState<any[]>([])
  const [loadingHistorial, setLoadingHistorial] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const date = new Date()
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
  const [stats, setStats] = useState({
    totalPedidos: 0,
    totalAnticipos: 0,
    totalVentas: 0,
    totalRestante: 0
  })
  const [showAbonoModal, setShowAbonoModal] = useState(false)
  const [abonoData, setAbonoData] = useState({ monto: '', imagen: '' })
  const [deliveryData, setDeliveryData] = useState({
    comprobante: '',
    pagoRestante: ''
  })
  const [editData, setEditData] = useState({
    marca: '',
    codigo: '',
    cantidad: '',
    descripcion: '',
    precioVenta: '',
    anticipo: '',
    fechaPedido: ''
  })
  const [formData, setFormData] = useState({
    marca: '',
    codigo: '',
    cantidad: '',
    descripcion: '',
    precioVenta: '',
    anticipo: '',
    fechaPedido: new Date().toISOString().split('T')[0]
  })
  const router = useRouter()
  const activeSucursalId = user?.sucursalId || (sucursalFiltro ? parseInt(sucursalFiltro, 10) : null)
  const activeSucursalNombre = user?.sucursal?.nombre || (sucursalFiltro ? (sucursalesDisponibles.find(s => String(s.id) === sucursalFiltro)?.nombre || 'Sin sucursal') : 'Sin sucursal')

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const token = localStorage.getItem('token')
        if (!token) {
          router.push('/auth/login')
          return
        }

        const response = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })
        if (response.ok) {
          const userData = await response.json()
          setUser(userData.user)
          if (userData.user.rol?.nombre === 'Administrador' && !userData.user.sucursalId) {
            const sucResponse = await fetch('/api/sucursales', {
              headers: {
                'Authorization': `Bearer ${token}`
              }
            })
            if (sucResponse.ok) {
              const sucData = await sucResponse.json()
              const sucursales = sucData.sucursales || []
              setSucursalesDisponibles(sucursales)
              if (sucursales.length > 0) {
                setSucursalFiltro(prev => prev || String(sucursales[0].id))
              }
            }
          }
        } else {
          router.push('/auth/login')
        }
      } catch (error) {
        router.push('/auth/login')
      }
    }

    fetchUser()
  }, [router])

  // Función para calcular estadísticas
  const calculateStats = (pedidos: PedidoEspecial[]) => {
    const totalPedidos = pedidos.reduce((sum, pedido) => sum + (pedido.total || 0), 0)
    const totalAnticipos = pedidos.reduce((sum, pedido) => sum + (pedido.anticipo || 0), 0)
    const totalVentas = pedidos.reduce((sum, pedido) => sum + (pedido.precioVenta * pedido.cantidad || 0), 0)

    // Restante = solo pedidos aún no cerrados (Entregado y Cancelado ya no tienen saldo pendiente)
    const totalRestante = pedidos
      .filter(p => p.estado !== 'Entregado' && p.estado !== 'Cancelado')
      .reduce((sum, p) => {
        const abonos = (p.abonos || []).reduce((s, a) => s + a.monto, 0)
        return sum + Math.max(0, (p.total || 0) - (p.anticipo || 0) - abonos)
      }, 0)

    setStats({
      totalPedidos,
      totalAnticipos,
      totalVentas,
      totalRestante
    })
  }

  const fetchPedidos = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      const query = new URLSearchParams({ month: selectedMonth })
      if (activeSucursalId) {
        query.set('sucursalId', String(activeSucursalId))
      }

      const response = await fetch(`/api/pedidos-especiales?${query.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })
      if (response.ok) {
        const data = await response.json()
        setPedidos(data.pedidos || [])
        calculateStats(data.pedidos || [])
      }
    } catch (error) {
      console.error('Error al cargar pedidos especiales:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      fetchPedidos()
    }
  }, [selectedMonth, sucursalFiltro, user])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      if (!activeSucursalId) {
        showModal('Debes seleccionar una sucursal')
        return
      }

      const response = await fetch('/api/pedidos-especiales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          ...formData,
          cantidad: parseInt(formData.cantidad),
          precioVenta: parseFloat(formData.precioVenta),
          total: calculateTotal(),
          anticipo: parseFloat(formData.anticipo),
          fechaPedido: new Date(formData.fechaPedido),
          estado: 'Pendiente',
          sucursalId: activeSucursalId
        }),
      })

      if (response.ok) {
        setShowForm(false)
        setFormData({
          marca: '',
          codigo: '',
          cantidad: '',
          descripcion: '',
          precioVenta: '',
          anticipo: '',
          fechaPedido: new Date().toISOString().split('T')[0]
        })
        fetchPedidos()
      }
    } catch (error) {
      console.error('Error al crear pedido especial:', error)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    
    // Campos que solo deben permitir números
    const numericFields = ['precioVenta', 'anticipo', 'cantidad']
    
    if (numericFields.includes(name)) {
      // Solo permitir números, punto decimal y cadena vacía
      const numericValue = value.replace(/[^0-9.]/g, '')
      // Evitar múltiples puntos decimales
      const parts = numericValue.split('.')
      const validValue = parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : numericValue
      
      setFormData(prev => ({ ...prev, [name]: validValue === '' ? '' : validValue }))
    } else {
      setFormData(prev => ({ ...prev, [name]: value }))
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Solo permitir números, punto decimal, backspace, delete, tab, escape, enter
    const allowedKeys = ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    const isNumber = /[0-9]/.test(e.key)
    const isDecimal = e.key === '.'
    const isAllowedKey = allowedKeys.includes(e.key)
    
    if (!isNumber && !isDecimal && !isAllowedKey) {
      e.preventDefault()
    }
    
    // Evitar múltiples puntos decimales
    if (isDecimal && (e.target as HTMLInputElement).value.includes('.')) {
      e.preventDefault()
    }
  }

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    
    // Campos que solo deben permitir números
    const numericFields = ['precioVenta', 'anticipo', 'cantidad']
    
    if (numericFields.includes(name)) {
      // Solo permitir números, punto decimal y cadena vacía
      const numericValue = value.replace(/[^0-9.]/g, '')
      // Evitar múltiples puntos decimales
      const parts = numericValue.split('.')
      const validValue = parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : numericValue
      
      setEditData(prev => ({ ...prev, [name]: validValue === '' ? '' : validValue }))
    } else {
      setEditData(prev => ({ ...prev, [name]: value }))
    }
  }

  // Función para calcular el total
  const calculateTotal = () => {
    const cantidad = parseInt(formData.cantidad)
    const precio = parseFloat(formData.precioVenta)
    if (!isNaN(cantidad) && !isNaN(precio)) {
      return cantidad * precio
    }
    return 0
  }

  const handleEdit = (pedido: PedidoEspecial) => {
    setSelectedPedido(pedido)
    setEditData({
      marca: pedido.marca,
      codigo: pedido.codigo,
      cantidad: pedido.cantidad.toString(),
      descripcion: pedido.descripcion,
      precioVenta: pedido.precioVenta.toString(),
      anticipo: pedido.anticipo.toString(),
      fechaPedido: new Date(pedido.fechaPedido).toISOString().split('T')[0]
    })
    setShowEditModal(true)
  }

  const handleCancelar = async (pedido: PedidoEspecial) => {
    showConfirm('¿Estás seguro de que quieres cancelar este pedido?', async () => {
      try {
        const token = localStorage.getItem('token')
        if (!token) {
          router.push('/auth/login')
          return
        }

        const response = await fetch(`/api/pedidos-especiales/${pedido.id}/estado`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ estado: 'Cancelado' }),
        })

        if (response.ok) {
          fetchPedidos()
          showModal('Pedido cancelado exitosamente', 'success')
        } else {
          showModal('Error al cancelar el pedido')
        }
      } catch (error) {
        console.error('Error al cancelar pedido:', error)
        showModal('Error al cancelar el pedido')
      }
    })
  }

  const handleRecibido = async (pedido: PedidoEspecial) => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      const response = await fetch(`/api/pedidos-especiales/${pedido.id}/estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ estado: 'Recibido' }),
      })

      if (response.ok) {
        fetchPedidos()
        showModal('Pedido marcado como recibido', 'success')
      } else {
        showModal('Error al actualizar el estado del pedido')
      }
    } catch (error) {
      console.error('Error al actualizar estado:', error)
      showModal('Error al actualizar el estado del pedido')
    }
  }

  const handleAvisado = async (pedido: PedidoEspecial) => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      const response = await fetch(`/api/pedidos-especiales/${pedido.id}/estado`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ estado: 'Avisado' }),
      })

      if (response.ok) {
        fetchPedidos()
        showModal('Cliente avisado exitosamente', 'success')
      } else {
        showModal('Error al actualizar el estado del pedido')
      }
    } catch (error) {
      console.error('Error al actualizar estado:', error)
      showModal('Error al actualizar el estado del pedido')
    }
  }

  const handleEntregar = (pedido: PedidoEspecial) => {
    setSelectedPedido(pedido)
    setDeliveryData({ comprobante: '', pagoRestante: '' })
    setShowDeliveryModal(true)
  }

  const handleDeliverySubmit = async () => {
    if (!selectedPedido || !deliveryData.comprobante) {
      showModal('Por favor, sube el comprobante de entrega')
      return
    }

    try {
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      const response = await fetch(`/api/pedidos-especiales/${selectedPedido.id}/entregar`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          comprobante: deliveryData.comprobante,
          pagoRestante: deliveryData.pagoRestante || 0
        }),
      })

      if (response.ok) {
        setShowDeliveryModal(false)
        setSelectedPedido(null)
        setDeliveryData({ comprobante: '', pagoRestante: '' })
        fetchPedidos()
        showModal('Pedido entregado exitosamente', 'success')
      } else {
        showModal('Error al entregar el pedido')
      }
    } catch (error) {
      console.error('Error al entregar pedido:', error)
      showModal('Error al entregar el pedido')
    }
  }

  const handleEliminar = (pedido: PedidoEspecial) => {
    showConfirm('¿Estás seguro de que quieres eliminar este pedido?', async () => {
      try {
        const token = localStorage.getItem('token')
        if (!token) {
          router.push('/auth/login')
          return
        }

        const response = await fetch(`/api/pedidos-especiales/${pedido.id}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        })

        if (response.ok) {
          fetchPedidos()
          showModal('Pedido eliminado exitosamente', 'success')
        } else {
          const errorData = await response.json()
          showModal(errorData.error || 'Error al eliminar el pedido')
        }
      } catch (error) {
        console.error('Error al eliminar pedido:', error)
        showModal('Error al eliminar el pedido')
      }
    })
  }

  const handleEditSubmit = async () => {
    if (!selectedPedido) return

    try {
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      const response = await fetch(`/api/pedidos-especiales/${selectedPedido.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          ...editData,
          cantidad: parseInt(editData.cantidad),
          precioVenta: parseFloat(editData.precioVenta),
          total: parseInt(editData.cantidad) * parseFloat(editData.precioVenta),
          anticipo: parseFloat(editData.anticipo),
          fechaPedido: new Date(editData.fechaPedido)
        }),
      })

      if (response.ok) {
        setShowEditModal(false)
        setSelectedPedido(null)
        fetchPedidos()
        showModal('Pedido actualizado exitosamente', 'success')
      } else {
        showModal('Error al actualizar el pedido')
      }
    } catch (error) {
      console.error('Error al actualizar pedido:', error)
      showModal('Error al actualizar el pedido')
    }
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      router.push('/auth/login')
    } catch (error) {
      console.error('Error al cerrar sesión:', error)
    }
  }

  const showModal = (message: string, type: 'success' | 'notification' = 'notification') => {
    setModalMessage(message)
    if (type === 'success') {
      setShowSuccessModal(true)
    } else {
      setShowNotificationModal(true)
    }
  }

  const showConfirm = (message: string, action: () => void) => {
    setModalMessage(message)
    setConfirmAction(() => action)
    setShowConfirmModal(true)
  }

  const handleConfirm = () => {
    if (confirmAction) {
      confirmAction()
    }
    setShowConfirmModal(false)
    setConfirmAction(null)
  }

  const handleShowDetails = async (pedido: PedidoEspecial) => {
    setSelectedPedido(pedido)
    setShowDetailsModal(true)
    
    // Cargar historial del pedido
    if (pedido.estado === 'Entregado') {
      await fetchPedidoHistorial(pedido.id)
    }
  }

  const fetchPedidoHistorial = async (pedidoId: number) => {
    try {
      setLoadingHistorial(true)
      const token = localStorage.getItem('token')
      if (!token) {
        router.push('/auth/login')
        return
      }

      const response = await fetch(`/api/pedidos-especiales/${pedidoId}/historial`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      if (response.ok) {
        const data = await response.json()
        setPedidoHistorial(data.historial)
      }
    } catch (error) {
      console.error('Error al cargar historial:', error)
    } finally {
      setLoadingHistorial(false)
    }
  }

  const handleAbonoOpen = (pedido: PedidoEspecial) => {
    setSelectedPedido(pedido)
    setAbonoData({ monto: '', imagen: '' })
    setShowAbonoModal(true)
  }

  const handleAbonoSubmit = async () => {
    if (!selectedPedido || !abonoData.monto) {
      showModal('Ingresa el monto del abono')
      return
    }
    try {
      const token = localStorage.getItem('token')
      if (!token) { router.push('/auth/login'); return }
      const res = await fetch(`/api/pedidos-especiales/${selectedPedido.id}/abonos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(abonoData)
      })
      if (res.ok) {
        setShowAbonoModal(false)
        fetchPedidos()
        showModal('Abono registrado exitosamente', 'success')
      } else {
        showModal((await res.json()).error || 'Error al registrar abono')
      }
    } catch {
      showModal('Error al registrar abono')
    }
  }

  const handleShowHistorial = (pedidoId: number) => {
    setSelectedPedido({ id: pedidoId } as PedidoEspecial)
    setShowHistorialModal(true)
  }

  // Función para obtener información de usuarios del historial
  const getUsuarioInfo = (accion: string) => {
    const historialItem = pedidoHistorial.find(item => item.accion === accion)
    return historialItem?.usuario?.nombre || 'N/A'
  }

  const getFechaAccion = (accion: string) => {
    const historialItem = pedidoHistorial.find(item => item.accion === accion)
    return historialItem ? new Date(historialItem.fechaAccion).toLocaleDateString() : 'N/A'
  }

  // Función para filtrar pedidos por término de búsqueda
  const filteredPedidos = pedidos.filter(pedido => 
    pedido.marca.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pedido.codigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pedido.descripcion.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pedido.estado.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Función para obtener pedidos de la página actual
  const getCurrentPagePedidos = () => {
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    return filteredPedidos.slice(startIndex, endIndex)
  }

  // Función para calcular el número total de páginas
  const totalPages = Math.ceil(filteredPedidos.length / itemsPerPage)

  // Función para manejar el cambio de página
  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  // Función para manejar la búsqueda
  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value)
    setCurrentPage(1) // Reset a la primera página cuando se busca
  }

  // Función para limpiar la búsqueda
  const clearSearch = () => {
    setSearchTerm('')
    setCurrentPage(1)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Cargando...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  const pedidosPendientes = filteredPedidos.filter(p => p.estado === 'Pendiente').length
  const pedidosRecibidos = filteredPedidos.filter(p => p.estado === 'Recibido').length
  const pedidosAvisados = filteredPedidos.filter(p => p.estado === 'Avisado').length
  const pedidosEntregados = filteredPedidos.filter(p => p.estado === 'Entregado').length
  const pedidosCancelados = filteredPedidos.filter(p => p.estado === 'Cancelado').length

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => router.push('/dashboard')}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Volver al Dashboard
              </button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Pedidos Especiales
                </h1>
                <p className="text-sm text-gray-600">
                  {activeSucursalNombre}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">{user.nombre}</p>
                <p className="text-xs text-gray-500">{user.rol.nombre}</p>
              </div>
              <button
                onClick={handleLogout}
                className="btn-secondary text-sm"
              >
                Cerrar Sesión
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="  mx-auto sm:px-0 lg:px-40 py-8">
        {/* Resumen */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-8">
          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-yellow-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-medium text-gray-900">Pendientes</h3>
                <p className="text-2xl font-bold text-yellow-600">{pedidosPendientes}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-orange-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-medium text-gray-900">Recibidos</h3>
                <p className="text-2xl font-bold text-orange-600">{pedidosRecibidos}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-medium text-gray-900">Avisados</h3>
                <p className="text-2xl font-bold text-blue-600">{pedidosAvisados}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-medium text-gray-900">Entregados</h3>
                <p className="text-2xl font-bold text-green-600">{pedidosEntregados}</p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-medium text-gray-900">Cancelados</h3>
                <p className="text-2xl font-bold text-red-600">{pedidosCancelados}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Controles superiores */}
        <div className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Mes y Año
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value)
                  setCurrentPage(1)
                }}
                className="input-field"
              />
            </div>
            {user?.rol?.nombre === 'Administrador' && sucursalesDisponibles.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sucursal
                </label>
                <select
                  value={sucursalFiltro}
                  onChange={(e) => {
                    setSucursalFiltro(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="input-field bg-white text-gray-900"
                >
                  {sucursalesDisponibles.map((sucursal) => (
                    <option key={sucursal.id} value={sucursal.id}>
                      {sucursal.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              onClick={() => setShowForm(!showForm)}
              className="btn-primary h-fit mt-6"
            >
              {showForm ? 'Cancelar' : '+ Nuevo Pedido Especial'}
            </button>
          </div>
        </div>

        {/* Estadísticas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
              </div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Total Pedidos</p>
                <p className="text-2xl font-semibold text-blue-600">{stats.totalPedidos}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                  </svg>
                </div>
              </div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Total Anticipos</p>
                <p className="text-2xl font-semibold text-green-600">${formatMoney(stats.totalAnticipos)}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Total Ventas</p>
                <p className="text-2xl font-semibold text-purple-600">${formatMoney(stats.totalVentas)}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-orange-100 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Restante</p>
                <p className="text-2xl font-semibold text-orange-600">${formatMoney(stats.totalRestante)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Barra de búsqueda */}
        <div className="mb-6">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Buscar por marca, código, descripción o estado..."
              value={searchTerm}
              onChange={handleSearch}
              className="block w-full pl-10 pr-12 py-3 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            />
            {searchTerm && (
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                <button
                  onClick={clearSearch}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}
          </div>
          {searchTerm && (
            <p className="mt-2 text-sm text-gray-600">
              Mostrando {filteredPedidos.length} de {pedidos.length} pedidos
            </p>
          )}
        </div>

        {/* Formulario para nuevo pedido */}
        {showForm && (
          <div className="card mb-8">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Nuevo Pedido Especial</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Marca
                  </label>
                  <input
                    type="text"
                    name="marca"
                    value={formData.marca}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Ej: Samsung, Apple, etc."
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Código
                  </label>
                  <input
                    type="text"
                    name="codigo"
                    value={formData.codigo}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Código del producto"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Cantidad
                  </label>
                  <input
                    type="text"
                    name="cantidad"
                    value={formData.cantidad}
                    onChange={handleChange}
                    onKeyPress={handleKeyPress}
                    className="input-field"
                    placeholder="1"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Precio de Venta
                  </label>
                  <input
                    type="text"
                    name="precioVenta"
                    value={formData.precioVenta}
                    onChange={handleChange}
                    onKeyPress={handleKeyPress}
                    className="input-field"
                    placeholder="0.00"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Anticipo
                  </label>
                  <input
                    type="text"
                    name="anticipo"
                    value={formData.anticipo}
                    onChange={handleChange}
                    onKeyPress={handleKeyPress}
                    className="input-field"
                    placeholder="0.00"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Fecha de Pedido
                  </label>
                  <input
                    type="date"
                    name="fechaPedido"
                    value={formData.fechaPedido}
                    onChange={handleChange}
                    className="input-field"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Descripción
                </label>
                <textarea
                  name="descripcion"
                  value={formData.descripcion}
                  onChange={handleChange}
                  className="input-field"
                  rows={3}
                  placeholder="Descripción detallada del producto..."
                  required
                />
              </div>
              <div className="flex justify-end space-x-4">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                >
                  Guardar Pedido
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Lista de pedidos especiales */}
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-medium text-gray-900">Historial de Pedidos Especiales</h3>
            {filteredPedidos.length > 0 && (
              <span className="text-sm text-gray-500">
                Página {currentPage} de {totalPages} ({filteredPedidos.length} pedidos)
              </span>
            )}
          </div>
          {filteredPedidos.length === 0 ? (
            <p className="text-gray-500 text-center py-8">
              {searchTerm ? 'No se encontraron pedidos que coincidan con la búsqueda' : 'No hay pedidos especiales registrados'}
            </p>
          ) : (
            <>
              {/* Vista de escritorio - Tabla */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Marca
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Código
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Descripción
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Cantidad
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Total
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Estado
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Creado por
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Fecha Creación
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Fecha Entrega
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Historial
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Acciones
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Edit/Delete
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {getCurrentPagePedidos().map((pedido) => (
                      <tr 
                        key={pedido.id}
                        className={pedido.estado === 'Entregado' ? 'cursor-pointer hover:bg-gray-50' : ''}
                        onClick={pedido.estado === 'Entregado' ? () => handleShowDetails(pedido) : undefined}
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {pedido.marca}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {pedido.codigo}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900">
                          {pedido.descripcion}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {pedido.cantidad}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="text-blue-600">${formatMoney(pedido.total)}</div>
                          {(() => {
                            const totalAbonos = (pedido.abonos || []).reduce((s, a) => s + a.monto, 0)
                            const saldo = pedido.total - pedido.anticipo - totalAbonos
                            return saldo > 0 && pedido.estado !== 'Cancelado' && pedido.estado !== 'Entregado' ? (
                              <div className="text-xs text-orange-600">Saldo: ${formatMoney(saldo)}</div>
                            ) : null
                          })()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            pedido.estado === 'Pendiente' ? 'bg-yellow-100 text-yellow-800' :
                            pedido.estado === 'Recibido' ? 'bg-orange-100 text-orange-800' :
                            pedido.estado === 'Avisado' ? 'bg-blue-100 text-blue-800' :
                            pedido.estado === 'Entregado' ? 'bg-green-100 text-green-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {pedido.estado}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {pedido.creador?.nombre || 'N/A'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {new Date(pedido.creadoEn).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {pedido.fechaEntrega ? new Date(pedido.fechaEntrega).toLocaleDateString() : 'Pendiente'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleShowHistorial(pedido.id)
                            }}
                            className="text-purple-600 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                          >
                            Ver Historial
                          </button>
                        </td>
                        {/* Columna Acciones - Solo cambio de estado */}
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex flex-wrap gap-1">
                            {/* Estado Pendiente - Botón Recibido */}
                            {pedido.estado === 'Pendiente' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleRecibido(pedido)
                                }}
                                className="text-orange-600 hover:text-orange-900 bg-orange-50 hover:bg-orange-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                              >
                                Recibido
                              </button>
                            )}
                            
                            {/* Estado En Proceso - Botón Entregar */}
                            {pedido.estado === 'En Proceso' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEntregar(pedido)
                                }}
                                className="text-green-600 hover:text-green-900 bg-green-50 hover:bg-green-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                              >
                                Entregar
                              </button>
                            )}
                            
                            {/* Estado Recibido - Botón Entregar */}
                            {pedido.estado === 'Recibido' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEntregar(pedido)
                                }}
                                className="text-green-600 hover:text-green-900 bg-green-50 hover:bg-green-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                              >
                                Entregar
                              </button>
                            )}
                            
                            {/* Estado Avisado - Botón Entregar */}
                            {pedido.estado === 'Avisado' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEntregar(pedido)
                                }}
                                className="text-green-600 hover:text-green-900 bg-green-50 hover:bg-green-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                              >
                                Entregar
                              </button>
                            )}
                            
                            {/* Botón Abono - Para estados activos con saldo pendiente */}
                            {['Pendiente','Recibido','Avisado'].includes(pedido.estado) && (() => {
                              const totalAbonos = (pedido.abonos || []).reduce((s, a) => s + a.monto, 0)
                              const saldo = pedido.total - pedido.anticipo - totalAbonos
                              return saldo > 0 ? (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleAbonoOpen(pedido) }}
                                  className="text-teal-600 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                                >
                                  + Abono
                                </button>
                              ) : null
                            })()}

                            {/* Estado Entregado - Solo texto */}
                            {pedido.estado === 'Entregado' && (
                              <span className="text-green-600 text-xs font-medium">✓ Entregado</span>
                            )}

                            {/* Estado Cancelado - Solo texto */}
                            {pedido.estado === 'Cancelado' && (
                              <span className="text-red-600 text-xs font-medium">✗ Cancelado</span>
                            )}
                          </div>
                        </td>

                        {/* Columna Edit/Delete - Editar y Eliminar */}
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex flex-wrap gap-1">
                            {/* Botón Editar - Disponible para todos los estados excepto Cancelado */}
                            {pedido.estado !== 'Cancelado' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEdit(pedido)
                                }}
                                className="text-blue-600 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                              >
                                Editar
                              </button>
                            )}
                            
                            {/* Botón Eliminar - Solo para Administradores, excepto Cancelado */}
                            {pedido.estado !== 'Cancelado' && user?.rol.nombre === 'Administrador' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEliminar(pedido)
                                }}
                                className="text-red-600 hover:text-red-900 bg-red-50 hover:bg-red-100 px-2 py-1 rounded text-xs font-medium transition-colors"
                              >
                                Eliminar
                              </button>
                            )}
                            
                            {/* Estado Cancelado - Sin botones */}
                            {pedido.estado === 'Cancelado' && (
                              <span className="text-gray-400 text-xs">-</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Vista móvil - Tarjetas */}
              <div className="lg:hidden space-y-4">
                {getCurrentPagePedidos().map((pedido) => (
                  <div 
                    key={pedido.id}
                    className={`bg-white border border-gray-200 rounded-lg p-4 shadow-sm ${
                      pedido.estado === 'Entregado' ? 'cursor-pointer hover:shadow-md transition-shadow' : ''
                    }`}
                    onClick={pedido.estado === 'Entregado' ? () => handleShowDetails(pedido) : undefined}
                  >
                    {/* Header de la tarjeta */}
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold text-gray-900">{pedido.marca}</h3>
                        <p className="text-sm text-gray-600">{pedido.codigo}</p>
                      </div>
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        pedido.estado === 'Pendiente' ? 'bg-yellow-100 text-yellow-800' :
                        pedido.estado === 'Recibido' ? 'bg-orange-100 text-orange-800' :
                        pedido.estado === 'Avisado' ? 'bg-blue-100 text-blue-800' :
                        pedido.estado === 'Entregado' ? 'bg-green-100 text-green-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {pedido.estado}
                      </span>
                    </div>

                    {/* Información del pedido */}
                    <div className="grid grid-cols-2 gap-3 mb-3 text-sm">
                      <div>
                        <span className="text-gray-500">Cantidad:</span>
                        <span className="ml-1 font-medium">{pedido.cantidad}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Total:</span>
                        <span className="ml-1 font-medium text-blue-600">${formatMoney(pedido.total)}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Creado por:</span>
                        <span className="ml-1 font-medium">{pedido.creador?.nombre || 'N/A'}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Fecha:</span>
                        <span className="ml-1 font-medium">{new Date(pedido.creadoEn).toLocaleDateString()}</span>
                      </div>
                    </div>

                    {/* Descripción */}
                    <div className="mb-3">
                      <p className="text-sm text-gray-700 line-clamp-2">{pedido.descripcion}</p>
                    </div>

                    {/* Sección de Acciones y Edit/Delete separadas */}
                    <div className="space-y-3">
                      {/* Botón Historial */}
                      <div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleShowHistorial(pedido.id)
                          }}
                          className="text-purple-600 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                        >
                          Historial
                        </button>
                      </div>
                      
                      {/* Acciones - Cambio de Estado */}
                      <div>
                        <p className="text-xs font-medium text-gray-500 mb-1">Acciones:</p>
                        <div className="flex flex-wrap gap-2">
                          {/* Estado Pendiente - Botón Recibido */}
                          {pedido.estado === 'Pendiente' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRecibido(pedido)
                              }}
                              className="text-orange-600 hover:text-orange-900 bg-orange-50 hover:bg-orange-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Recibido
                            </button>
                          )}
                          
                          {/* Estado En Proceso - Botón Entregar */}
                          {pedido.estado === 'En Proceso' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEntregar(pedido)
                              }}
                              className="text-green-600 hover:text-green-900 bg-green-50 hover:bg-green-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Entregar
                            </button>
                          )}
                          
                          {/* Estado Recibido - Botón Entregar */}
                          {pedido.estado === 'Recibido' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEntregar(pedido)
                              }}
                              className="text-green-600 hover:text-green-900 bg-green-50 hover:bg-green-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Entregar
                            </button>
                          )}
                          
                          {/* Estado Avisado - Botón Entregar */}
                          {pedido.estado === 'Avisado' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEntregar(pedido)
                              }}
                              className="text-green-600 hover:text-green-900 bg-green-50 hover:bg-green-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Entregar
                            </button>
                          )}
                          
                          {/* Estado Entregado - Solo texto */}
                          {pedido.estado === 'Entregado' && (
                            <span className="text-green-600 text-xs font-medium px-3 py-1 bg-green-50 rounded">✓ Entregado</span>
                          )}
                          
                          {/* Estado Cancelado - Solo texto */}
                          {pedido.estado === 'Cancelado' && (
                            <span className="text-red-600 text-xs font-medium px-3 py-1 bg-red-50 rounded">✗ Cancelado</span>
                          )}
                        </div>
                      </div>
                      
                      {/* Edit/Delete */}
                      <div>
                        <p className="text-xs font-medium text-gray-500 mb-1">Edit/Delete:</p>
                        <div className="flex flex-wrap gap-2">
                          {/* Botón Editar - Disponible para todos los estados excepto Cancelado */}
                          {pedido.estado !== 'Cancelado' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEdit(pedido)
                              }}
                              className="text-blue-600 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Editar
                            </button>
                          )}
                          
                          {/* Botón Eliminar - Solo para Administradores, excepto Cancelado */}
                          {pedido.estado !== 'Cancelado' && user?.rol.nombre === 'Administrador' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEliminar(pedido)
                              }}
                              className="text-red-600 hover:text-red-900 bg-red-50 hover:bg-red-100 px-3 py-1 rounded text-xs font-medium transition-colors"
                            >
                              Eliminar
                            </button>
                          )}
                          
                          {/* Estado Cancelado - Sin botones */}
                          {pedido.estado === 'Cancelado' && (
                            <span className="text-gray-400 text-xs">-</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Paginación */}
          {totalPages > 1 && (
            <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6">
              <div className="flex-1 flex justify-between sm:hidden">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Anterior
                </button>
                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Siguiente
                </button>
              </div>
              <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm text-gray-700">
                    Mostrando{' '}
                    <span className="font-medium">
                      {Math.min((currentPage - 1) * itemsPerPage + 1, filteredPedidos.length)}
                    </span>{' '}
                    a{' '}
                    <span className="font-medium">
                      {Math.min(currentPage * itemsPerPage, filteredPedidos.length)}
                    </span>{' '}
                    de{' '}
                    <span className="font-medium">{filteredPedidos.length}</span>{' '}
                    resultados
                  </p>
                </div>
                <div>
                  <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                    <button
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span className="sr-only">Anterior</span>
                      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    </button>
                    
                    {/* Números de página */}
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                      // Mostrar solo algunas páginas alrededor de la actual
                      if (
                        page === 1 ||
                        page === totalPages ||
                        (page >= currentPage - 1 && page <= currentPage + 1)
                      ) {
                        return (
                          <button
                            key={page}
                            onClick={() => handlePageChange(page)}
                            className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                              page === currentPage
                                ? 'z-10 bg-blue-50 border-blue-500 text-blue-600'
                                : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                            }`}
                          >
                            {page}
                          </button>
                        )
                      } else if (
                        page === currentPage - 2 ||
                        page === currentPage + 2
                      ) {
                        return (
                          <span key={page} className="relative inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-700">
                            ...
                          </span>
                        )
                      }
                      return null
                    })}
                    
                    <button
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                      className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span className="sr-only">Siguiente</span>
                      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </nav>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modal de Entrega */}
      {showDeliveryModal && selectedPedido && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Entregar Pedido: {selectedPedido.marca} - {selectedPedido.codigo}
              </h3>
              
              <div className="space-y-4">
                {/* Resumen del pedido */}
                {(() => {
                  const totalAbonos = (selectedPedido.abonos || []).reduce((s, a) => s + a.monto, 0)
                  const restante = (selectedPedido.total ?? 0) - (selectedPedido.anticipo ?? 0) - totalAbonos
                  return restante > 0 ? (
                    <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
                      <p className="text-sm text-yellow-800 font-medium">Saldo pendiente: ${formatMoney(restante)}</p>
                      <div className="mt-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Pago recibido al entregar
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={restante}
                          step="0.01"
                          placeholder={`Máx. $${formatMoney(restante)}`}
                          value={deliveryData.pagoRestante}
                          onChange={(e) => setDeliveryData(prev => ({ ...prev, pagoRestante: e.target.value }))}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <p className="text-xs text-gray-500 mt-1">Se sumará automáticamente a Abonos Crédito en Control de hoy</p>
                      </div>
                    </div>
                  ) : null
                })()}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Comprobante de Entrega
                  </label>
                  <UploadThingComponent
                    onUploadComplete={(url) => {
                      setDeliveryData(prev => ({ ...prev, comprobante: url }))
                    }}
                    onUploadError={(error: Error) => {
                      console.error('Error uploading comprobante:', error)
                      alert('Error al subir comprobante: ' + error.message)
                    }}
                  />
                  {deliveryData.comprobante && (
                    <p className="text-sm text-green-600 mt-1">✓ Comprobante subido</p>
                  )}
                </div>

              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowDeliveryModal(false)}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeliverySubmit}
                  disabled={!deliveryData.comprobante}
                  className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                >
                  Confirmar Entrega
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Edición */}
      {showEditModal && selectedPedido && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-10 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Editar Pedido: {selectedPedido.marca} - {selectedPedido.codigo}
              </h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={editData.marca}
                    onChange={(e) => setEditData(prev => ({ ...prev, marca: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Código
                  </label>
                  <input
                    type="text"
                    value={editData.codigo}
                    onChange={(e) => setEditData(prev => ({ ...prev, codigo: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Cantidad
                  </label>
                  <input
                    type="text"
                    name="cantidad"
                    value={editData.cantidad}
                    onChange={handleEditChange}
                    onKeyPress={handleKeyPress}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Precio de Venta
                  </label>
                  <input
                    type="text"
                    name="precioVenta"
                    value={editData.precioVenta}
                    onChange={handleEditChange}
                    onKeyPress={handleKeyPress}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Anticipo
                  </label>
                  <input
                    type="text"
                    name="anticipo"
                    value={editData.anticipo}
                    onChange={handleEditChange}
                    onKeyPress={handleKeyPress}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Descripción
                  </label>
                  <textarea
                    value={editData.descripcion}
                    onChange={(e) => setEditData(prev => ({ ...prev, descripcion: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    rows={3}
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleEditSubmit}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  Guardar Cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalles del Pedido */}
      {showDetailsModal && selectedPedido && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-10 mx-auto p-5 border w-11/12 max-w-4xl shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900">
                  Detalles del Pedido: {selectedPedido.marca} - {selectedPedido.codigo}
                </h3>
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Información del Pedido */}
                <div className="space-y-4">
                  <h4 className="text-md font-semibold text-gray-800 border-b pb-2">Información del Pedido</h4>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Marca</label>
                      <p className="text-sm text-gray-900">{selectedPedido.marca}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Código</label>
                      <p className="text-sm text-gray-900">{selectedPedido.codigo}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Cantidad</label>
                      <p className="text-sm text-gray-900">{selectedPedido.cantidad}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Precio de Venta</label>
                      <p className="text-sm text-gray-900">${formatMoney(selectedPedido.precioVenta)}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Total</label>
                      <p className="text-sm font-bold text-blue-600">${formatMoney(selectedPedido.total)}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Anticipo</label>
                      <p className="text-sm text-gray-900">${formatMoney(selectedPedido.anticipo)}</p>
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-600">Descripción</label>
                    <p className="text-sm text-gray-900 mt-1 p-3 bg-gray-50 rounded-md">{selectedPedido.descripcion}</p>
                  </div>
                </div>

                {/* Fechas y Estado */}
                <div className="space-y-4">
                  <h4 className="text-md font-semibold text-gray-800 border-b pb-2">Fechas y Estado</h4>
                  
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Fecha de Pedido</label>
                      <p className="text-sm text-gray-900">{new Date(selectedPedido.fechaPedido).toLocaleDateString()}</p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Fecha de Entrega</label>
                      <p className="text-sm text-gray-900">
                        {selectedPedido.fechaEntrega ? new Date(selectedPedido.fechaEntrega).toLocaleDateString() : 'Pendiente'}
                      </p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Estado</label>
                      <span className={`inline-flex px-3 py-1 text-sm font-semibold rounded-full ${
                        selectedPedido.estado === 'Pendiente' ? 'bg-yellow-100 text-yellow-800' :
                        selectedPedido.estado === 'En Proceso' ? 'bg-blue-100 text-blue-800' :
                        selectedPedido.estado === 'Recibido' ? 'bg-orange-100 text-orange-800' :
                        selectedPedido.estado === 'Avisado' ? 'bg-blue-100 text-blue-800' :
                        selectedPedido.estado === 'Entregado' ? 'bg-green-100 text-green-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {selectedPedido.estado}
                      </span>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Usuario Responsable</label>
                      <p className="text-sm text-gray-900">{selectedPedido.usuario?.nombre || 'N/A'}</p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Creado por</label>
                      <p className="text-sm text-gray-900">{selectedPedido.creador?.nombre || 'N/A'}</p>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Última actualización por</label>
                      <p className="text-sm text-gray-900">{selectedPedido.actualizador?.nombre || 'N/A'}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Información de Proceso para Pedidos Entregados */}
              {selectedPedido.estado === 'Entregado' && (
                <div className="mt-6">
                  <h4 className="text-md font-semibold text-gray-800 border-b pb-2 mb-4">Proceso de Entrega</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Fecha de Recepción</label>
                        <p className="text-sm text-gray-900">
                          {loadingHistorial ? 'Cargando...' : getFechaAccion('RECIBIDO')}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Fecha de Aviso al Cliente</label>
                        <p className="text-sm text-gray-900">
                          {loadingHistorial ? 'Cargando...' : getFechaAccion('AVISADO')}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Fecha de Entrega</label>
                        <p className="text-sm text-gray-900">
                          {loadingHistorial ? 'Cargando...' : getFechaAccion('ENTREGADO')}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Recibido por</label>
                        <p className="text-sm text-gray-900">
                          {loadingHistorial ? 'Cargando...' : getUsuarioInfo('RECIBIDO')}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Avisado por</label>
                        <p className="text-sm text-gray-900">
                          {loadingHistorial ? 'Cargando...' : getUsuarioInfo('AVISADO')}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Entregado por</label>
                        <p className="text-sm text-gray-900">
                          {loadingHistorial ? 'Cargando...' : getUsuarioInfo('ENTREGADO')}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Comprobante de Entrega */}
              {selectedPedido.comprobante && (
                <div className="mt-6">
                  <h4 className="text-md font-semibold text-gray-800 border-b pb-2 mb-4">Comprobante de Entrega</h4>
                  <div className="flex justify-center">
                    <img 
                      src={selectedPedido.comprobante} 
                      alt="Comprobante de entrega" 
                      className="max-w-full h-auto max-h-96 rounded-lg shadow-md"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end mt-6">
                <button
                  onClick={() => {
                    setShowDetailsModal(false)
                    setPedidoHistorial([])
                    setLoadingHistorial(false)
                  }}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3 text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-yellow-100">
                <svg className="h-6 w-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mt-4">Confirmar Acción</h3>
              <div className="mt-2">
                <p className="text-sm text-gray-500">{modalMessage}</p>
              </div>
              <div className="flex justify-center space-x-3 mt-6">
                <button
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirm}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Éxito */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3 text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100">
                <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mt-4">¡Éxito!</h3>
              <div className="mt-2">
                <p className="text-sm text-gray-500">{modalMessage}</p>
              </div>
              <div className="flex justify-center mt-6">
                <button
                  onClick={() => setShowSuccessModal(false)}
                  className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Notificación */}
      {showNotificationModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3 text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100">
                <svg className="h-6 w-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mt-4">Atención</h3>
              <div className="mt-2">
                <p className="text-sm text-gray-500">{modalMessage}</p>
              </div>
              <div className="flex justify-center mt-6">
                <button
                  onClick={() => setShowNotificationModal(false)}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Historial */}
      {showHistorialModal && selectedPedido && (
        <PedidoHistorial
          pedidoId={selectedPedido.id}
          isOpen={showHistorialModal}
          onClose={() => setShowHistorialModal(false)}
        />
      )}

      {/* Modal Registrar Abono */}
      {showAbonoModal && selectedPedido && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              Registrar Abono — {selectedPedido.marca} {selectedPedido.codigo}
            </h3>
            {(() => {
              const totalAbonos = (selectedPedido.abonos || []).reduce((s, a) => s + a.monto, 0)
              const saldo = selectedPedido.total - selectedPedido.anticipo - totalAbonos
              return (
                <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-4 text-sm">
                  <div className="flex justify-between"><span className="text-gray-600">Total pedido:</span><span className="font-medium">${formatMoney(selectedPedido.total)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-600">Anticipo inicial:</span><span className="font-medium">${formatMoney(selectedPedido.anticipo)}</span></div>
                  {totalAbonos > 0 && <div className="flex justify-between"><span className="text-gray-600">Abonos previos:</span><span className="font-medium">${formatMoney(totalAbonos)}</span></div>}
                  <div className="flex justify-between border-t border-blue-200 mt-1 pt-1"><span className="font-semibold text-blue-800">Saldo pendiente:</span><span className="font-bold text-blue-800">${formatMoney(saldo)}</span></div>
                </div>
              )
            })()}
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Monto del abono *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={abonoData.monto}
                  onChange={e => setAbonoData(p => ({ ...p, monto: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="0.00"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-5">
              <button onClick={() => setShowAbonoModal(false)} className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400">Cancelar</button>
              <button onClick={handleAbonoSubmit} className="px-4 py-2 bg-teal-600 text-white rounded-md hover:bg-teal-700">Registrar Abono</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
