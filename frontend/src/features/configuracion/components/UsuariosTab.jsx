import React, { useState, useEffect } from 'react';
import Button from '../../../shared/ui/Button';
import Input from '../../../shared/ui/Input';
import Badge from '../../../shared/ui/Badge';
import api from '../../../services/http/api';
import { useToast } from '../../../context/ToastContext';
import { Plus, Mail, Edit3, Trash2, X, CheckCircle, UserCheck, KeyRound, Sparkles, Copy, Check } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import ConfirmDialog from '../../../shared/ui/ConfirmDialog';
import Modal from '../../../shared/ui/Modal';
import { generateSecurePassword } from '../../../shared/utils/passwordGenerator';

const UsuariosTab = () => {
  const { user } = useAuth();
  const isAdmin = user?.roles?.some(r => {
    const roleName = typeof r === 'string' ? r : (r?.nombre || '');
    return roleName.toLowerCase() === 'administrador';
  }) || (user?.hasPermission ? user.hasPermission('Usuarios', 'puede_ver') : false);

  if (!isAdmin) {
    return (
      <div className="space-y-6 animate-fade-in font-sans select-none">
        <div>
          <h2 className="text-lg font-bold text-neutral-800 tracking-tight">Mi Perfil</h2>
          <p className="text-xs text-neutral-400 mt-0.5">Información personal y seguridad de cuenta.</p>
        </div>

        <div className="border border-neutral-200/80 rounded-2xl shadow-xs overflow-hidden bg-white p-6 max-w-md space-y-4">
          <div className="flex items-center space-x-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xl shadow-inner">
              {user?.nombre?.charAt(0) || 'U'}
            </div>
            <div>
              <h3 className="font-extrabold text-neutral-800 text-sm uppercase">{user?.nombre_completo || 'Usuario'}</h3>
              <p className="text-[10px] font-bold text-neutral-400 mt-0.5 uppercase tracking-wider">Encargado de Caja</p>
            </div>
          </div>

          <div className="border-t border-neutral-100 pt-4 space-y-2 text-xs font-semibold text-neutral-600">
            <div className="flex items-center space-x-2">
              <span className="text-neutral-400">Email:</span>
              <span className="text-neutral-800 font-bold">{user?.correo || '—'}</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-neutral-400">Cargo:</span>
              <span className="text-neutral-800 font-bold">{user?.cargo || 'Encargado'}</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-neutral-400">Estado de cuenta:</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                ACTIVO
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [emailError, setEmailError] = useState('');
  const activeAdminsCount = users.filter(u => u.rol === 'Administrador' && (u.estado === 'activo' || u.estado === 'Activo')).length;
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    loading: false,
  });

  const closeConfirm = () => setConfirmState(prev => ({ ...prev, isOpen: false }));
  const [userForm, setUserForm] = useState({
    nombre: '',
    apellidos: '',
    cargo: '',
    correo: '',
    rol_id: '2', // default Encargado
    estado: 'activo',
  });
  const [tempPassword, setTempPassword] = useState('');
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // ─── Estados para Reseteo de Contraseña ───
  const [showResetModal, setShowResetModal] = useState(false);
  const [userForReset, setUserForReset] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetExigirCambio, setResetExigirCambio] = useState(true);
  const [resettingUser, setResettingUser] = useState(false);

  const [showResetSuccessModal, setShowResetSuccessModal] = useState(false);
  const [resetSuccessData, setResetSuccessData] = useState({ nombre: '', correo: '', password: '', exige_cambio: false });
  const [copiedReset, setCopiedReset] = useState(false);

  const handleOpenResetModal = (u) => {
    setUserForReset(u);
    setResetPasswordVal(generateSecurePassword(14));
    setResetExigirCambio(true);
    setShowResetModal(true);
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (!userForReset) return;

    setResettingUser(true);
    try {
      const response = await api.configuracion.usuarios.resetearContrasena(userForReset.id, {
        nueva_contrasena: resetPasswordVal || undefined,
        exigir_cambio: resetExigirCambio,
      });

      if (response.data?.success) {
        setShowResetModal(false);
        const passFinal = response.data?.data?.password_temporal || resetPasswordVal;
        setResetSuccessData({
          nombre: `${userForReset.nombre} ${userForReset.apellidos || ''}`.trim(),
          correo: userForReset.correo,
          password: passFinal,
          exige_cambio: response.data?.data?.exige_cambio ?? resetExigirCambio,
        });
        setShowResetSuccessModal(true);
        showToast('Contraseña restablecida con éxito.', 'success');
      } else {
        showToast(response.data?.message || 'Error al restablecer la contraseña.', 'error');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Error al conectar con el servidor.', 'error');
    } finally {
      setResettingUser(false);
    }
  };

  const handleCopyResetPass = async () => {
    if (!resetSuccessData.password) return;
    try {
      await navigator.clipboard.writeText(resetSuccessData.password);
      setCopiedReset(true);
      setTimeout(() => setCopiedReset(false), 2500);
      showToast('Contraseña copiada al portapapeles', 'info');
    } catch {
      // fallback
    }
  };

  const isLocked = (bloqueadoHasta) => {
    if (!bloqueadoHasta) return false;
    return new Date(bloqueadoHasta) > new Date();
  };

  const formatBloqueo = (bloqueadoHasta) => {
    if (!bloqueadoHasta) return '';
    return new Date(bloqueadoHasta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleUnlockUsuario = (userId) => {
    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de desbloquear este usuario?',
      message: 'Desbloqueará la cuenta de este usuario, permitiéndole intentar iniciar sesión nuevamente. Los contadores de intentos fallidos se restablecerán.',
      confirmText: 'Desbloquear usuario',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        try {
          const response = await api.configuracion.usuarios.unlock(userId);
          if (response.data?.success || response.status === 200) {
            showToast("Cuenta desbloqueada con éxito.", "success");
            loadUsersData();
          }
        } catch (err) {
          console.error(err);
          const msg = err.response?.data?.message || "No se pudo desbloquear la cuenta.";
          showToast(msg, "error");
        } finally {
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  const handleActivarManualmente = (targetUser) => {
    setConfirmState({
      isOpen: true,
      title: '¿Activar y verificar este usuario manualmente?',
      message: `Esta acción marcará el correo de ${targetUser.nombre} (${targetUser.email}) como verificado y activará su cuenta inmediatamente en el sistema.`,
      confirmText: 'Activar y Verificar Cuenta',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        try {
          const response = await api.configuracion.usuarios.activarManualmente(targetUser.id);
          if (response.data?.success || response.status === 200) {
            showToast("Cuenta activada y correo verificado con éxito.", "success");
            loadUsersData();
          }
        } catch (err) {
          console.error(err);
          const msg = err.response?.data?.message || "No se pudo activar la cuenta.";
          showToast(msg, "error");
        } finally {
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  const loadUsersData = () => {
    setLoadingUsers(true);
    api.configuracion.usuarios.listar()
      .then(res => {
        const list = res.data?.data || res.data || [];
        setUsers(list.map(u => ({
          id: u.id_usuario,
          nombre_solo: u.nombre,
          apellidos: u.apellidos,
          nombre: `${u.nombre} ${u.apellidos}`,
          email: u.correo,
          cargo: u.cargo,
          rol: u.roles?.[0] || 'Encargado',
          rol_id: u.roles?.[0] === 'Administrador' ? 1 : 2,
          estado: u.estado || 'activo',
          correo_verificado_en: u.correo_verificado_en,
          bloqueado_hasta: u.bloqueado_hasta,
          mfa_enabled: u.mfa_enabled,
        })));
      })
      .catch(err => {
        console.error("Error al cargar los usuarios:", err);
        showToast("Error al cargar los usuarios de la base de datos.", "error");
      })
      .finally(() => {
        setLoadingUsers(false);
      });
  };

  useEffect(() => {
    loadUsersData();
  }, []);

  const handleOpenUserModal = (user = null) => {
    setEmailError('');
    if (user) {
      setEditingUser(user);
      setUserForm({
        nombre: user.nombre_solo || '',
        apellidos: user.apellidos || '',
        cargo: user.cargo || '',
        correo: user.email || '',
        rol_id: String(user.rol_id || '2'),
        estado: user.estado || 'activo',
      });
    } else {
      setEditingUser(null);
      setUserForm({
        nombre: '',
        apellidos: '',
        cargo: '',
        correo: '',
        rol_id: '2',
        estado: 'activo',
      });
    }
    setShowUserModal(true);
  };

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (editingUser) {
        const response = await api.configuracion.usuarios.actualizar(editingUser.id, {
          nombre: userForm.nombre,
          apellidos: userForm.apellidos,
          cargo: userForm.cargo,
          correo: userForm.correo,
          roles: [Number(userForm.rol_id)],
          estado: userForm.estado,
        });
        if (response.data?.success || response.status === 200) {
          showToast("Usuario actualizado con éxito.", "success");
          setShowUserModal(false);
          loadUsersData();
        }
      } else {
        const response = await api.configuracion.usuarios.crear({
          nombre: userForm.nombre,
          apellidos: userForm.apellidos,
          cargo: userForm.cargo,
          correo: userForm.correo,
          roles: [Number(userForm.rol_id)],
        });
        if (response.data?.success || response.status === 201) {
          showToast("Usuario registrado con éxito.", "success");
          setShowUserModal(false);
          setTempPassword(response.data?.data?.contrasena_temporal || '');
          setShowPasswordModal(true);
          loadUsersData();
        }
      }
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.message || "Error al procesar el usuario.";
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEliminarUsuario = (userId) => {
    setConfirmState({
      isOpen: true,
      title: '¿Está seguro de desactivar este usuario?',
      message: 'Desactivará el acceso de este usuario al sistema de forma inmediata. Esta acción se puede revertir posteriormente editando el usuario, pero afectará su sesión activa de inmediato.',
      confirmText: 'Desactivar usuario',
      onConfirm: async () => {
        setConfirmState(prev => ({ ...prev, loading: true }));
        try {
          const response = await api.configuracion.usuarios.eliminar(userId);
          if (response.data?.success || response.status === 200) {
            showToast("Usuario desactivado correctamente.", "success");
            loadUsersData();
          }
        } catch (err) {
          console.error(err);
          const msg = err.response?.data?.message || "No se pudo desactivar el usuario.";
          showToast(msg, "error");
        } finally {
          setConfirmState(prev => ({ ...prev, isOpen: false, loading: false }));
        }
      }
    });
  };

  const isEditingLastActiveAdmin = editingUser && editingUser.rol === 'Administrador' && (editingUser.estado === 'activo' || editingUser.estado === 'Activo') && activeAdminsCount === 1;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-800 tracking-tight">Gestión de Usuarios</h2>
          <p className="text-xs text-neutral-400 mt-0.5">Control de cuentas de cajeros, roles administrativos y personal boutique.</p>
        </div>
        <Button 
          onClick={() => handleOpenUserModal(null)}
          className="bg-[#E31E24] hover:bg-[#C6151B] text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center space-x-1.5 shadow-md shadow-[#E31E24]/10 transition-all cursor-pointer"
        >
          <Plus size={14} />
          <span>Nuevo Usuario</span>
        </Button>
      </div>

      {/* Users Table Card */}
      <div className="border border-neutral-200/80 rounded-2xl shadow-xs overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs text-neutral-700">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-400 font-bold uppercase tracking-wider">
                <th className="py-3.5 px-4">Nombre</th>
                <th className="py-3.5 px-4">Cargo</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Rol</th>
                <th className="py-3.5 px-4 text-center">2FA Correo</th>
                <th className="py-3.5 px-4 text-center">Estado</th>
                <th className="py-3.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loadingUsers ? (
                <tr>
                  <td colSpan="7" className="text-center py-10 text-neutral-400">
                    Cargando usuarios...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-10 text-neutral-400">
                    No se encontraron usuarios en el sistema.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="border-b border-neutral-100 hover:bg-neutral-50/50 transition-all font-semibold">
                    <td className="py-3 px-4 text-neutral-800 font-bold flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xs shrink-0">
                        {u.nombre_solo?.charAt(0) || 'U'}
                      </div>
                      <div>
                        <div className="font-bold text-neutral-800">{u.nombre}</div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-neutral-500 font-medium">{u.cargo || '-'}</td>
                    <td className="py-3 px-4 text-neutral-500 font-medium">
                      <span className="flex items-center space-x-1.5">
                        <Mail size={12} className="text-neutral-400" />
                        <span>{u.email}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <Badge 
                        variant={u.rol === 'Administrador' ? 'success' : 'info'}
                        className="text-[9px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wide"
                      >
                        {u.rol}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        ACTIVO (OTP)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isLocked(u.bloqueado_hasta) ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200" title={`Bloqueado hasta ${u.bloqueado_hasta}`}>
                          <span className="w-1.5 h-1.5 rounded-full inline-block mr-1.5 bg-amber-500 animate-pulse" />
                          BLOQUEADO ({formatBloqueo(u.bloqueado_hasta)})
                        </span>
                      ) : (
                        <div className="flex flex-col items-center gap-1">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold ${
                            u.estado === 'activo' || u.estado === 'Activo'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full inline-block mr-1.5 ${
                              u.estado === 'activo' || u.estado === 'Activo' ? 'bg-emerald-500 animate-pulse' : 'bg-neutral-400'
                            }`} />
                            {u.estado?.toUpperCase() || 'ACTIVO'}
                          </span>
                          {!u.correo_verificado_en && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold bg-rose-50 text-rose-600 border border-rose-200" title="Correo aún no verificado por OTP">
                              Email no verificado
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center space-x-1.5">
                        {(!u.correo_verificado_en || u.estado === 'inactivo') && (
                          <button 
                            onClick={() => handleActivarManualmente(u)}
                            className="p-1.5 flex items-center space-x-1 rounded-lg border border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 transition-all text-emerald-600 font-bold text-[10px] cursor-pointer"
                            title="Verificar correo y activar cuenta manualmente"
                          >
                            <UserCheck size={12} />
                            <span>Activar</span>
                          </button>
                        )}
                        {isLocked(u.bloqueado_hasta) && (
                          <button 
                            onClick={() => handleUnlockUsuario(u.id)}
                            className="p-1.5 rounded-lg border border-neutral-200 hover:bg-emerald-50 hover:text-emerald-600 transition-all text-neutral-400 cursor-pointer"
                            title="Desbloquear cuenta ahora"
                          >
                            <CheckCircle size={13} />
                          </button>
                        )}
                        <button 
                          onClick={() => handleOpenUserModal(u)}
                          className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 hover:text-blue-600 transition-all text-neutral-400 cursor-pointer"
                          title="Editar usuario"
                        >
                          <Edit3 size={13} />
                        </button>
                        {Number(u.id) !== Number(user?.id_usuario || user?.id) && (
                          <button
                            onClick={() => handleOpenResetModal(u)}
                            className="p-1.5 flex items-center space-x-1 rounded-lg border border-neutral-200 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300 transition-all text-neutral-500 font-bold text-[10px] cursor-pointer"
                            title="Resetear contraseña de este usuario"
                          >
                            <KeyRound size={12} className="text-amber-600" />
                            <span>Resetear</span>
                          </button>
                        )}
                        {(() => {
                          const isLastActiveAdmin = u.rol === 'Administrador' && (u.estado === 'activo' || u.estado === 'Activo') && activeAdminsCount === 1;
                          return (
                            <button 
                              onClick={() => {
                                if (isLastActiveAdmin) return;
                                handleEliminarUsuario(u.id);
                              }}
                              disabled={isLastActiveAdmin}
                              className={`p-1.5 flex items-center space-x-1 rounded-lg border transition-all text-[10px] font-bold cursor-pointer ${
                                isLastActiveAdmin 
                                  ? 'opacity-50 cursor-not-allowed bg-neutral-100 text-neutral-400 border-neutral-200'
                                  : 'hover:bg-amber-50 hover:text-amber-600 border-neutral-200 hover:border-amber-200 text-neutral-500'
                              }`}
                              title={isLastActiveAdmin ? "No se puede desactivar al último administrador activo" : "Desactivar cuenta"}
                            >
                              <Trash2 size={11} className={isLastActiveAdmin ? 'text-neutral-400' : 'text-amber-500'} />
                              <span>Desactivar</span>
                            </button>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── MODAL: CREATE/EDIT USER ─────────────────────────────────────── */}
      <Modal
        isOpen={showUserModal}
        onClose={() => setShowUserModal(false)}
        title={editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}
        size="lg"
        closeOnBackdrop={!submitting}
        closeOnEscape={!submitting}
        footer={
          <div className="flex justify-end space-x-2 w-full">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setShowUserModal(false)}
              className="py-2 px-4 rounded-xl cursor-pointer bg-white"
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button 
              type="submit" 
              form="form-user"
              className="bg-primary hover:bg-[#C6151B] text-white py-2 px-4 rounded-xl cursor-pointer font-bold disabled:opacity-60 disabled:cursor-not-allowed"
              disabled={submitting}
            >
              {submitting ? 'Guardando...' : 'Guardar Cambios'}
            </Button>
          </div>
        }
      >
        <form id="form-user" onSubmit={handleUserSubmit} className="space-y-4 text-xs font-semibold text-neutral-700 pt-1">
              
              {/* Sección: Datos Personales */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider">
                  Datos Personales
                </h4>
                
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">
                      Nombre <span className="text-red-500">*</span>
                    </label>
                    <Input
                      value={userForm.nombre}
                      onChange={(e) => setUserForm({ ...userForm, nombre: e.target.value })}
                      required
                      placeholder="Ej: Sonia"
                      className="!py-2"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">
                      Apellidos <span className="text-red-500">*</span>
                    </label>
                    <Input
                      value={userForm.apellidos}
                      onChange={(e) => setUserForm({ ...userForm, apellidos: e.target.value })}
                      required
                      placeholder="Ej: Villalba"
                      className="!py-2"
                    />
                  </div>
                </div>
 
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">Cargo</label>
                    <select
                      value={
                        ['Administrador', 'Administradora', 'Cajero', 'Cajera', 'Encargado', 'Encargada'].includes(userForm.cargo)
                          ? userForm.cargo
                          : userForm.cargo === ''
                          ? ''
                          : 'Otro'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'Otro') {
                          setUserForm({ ...userForm, cargo: 'Otro' });
                        } else {
                          setUserForm({ ...userForm, cargo: val });
                        }
                      }}
                      className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-primary text-xs font-bold text-neutral-800 transition-all"
                    >
                      <option value="">Seleccionar cargo...</option>
                      <option value="Administrador">Administrador</option>
                      <option value="Administradora">Administradora</option>
                      <option value="Cajero">Cajero</option>
                      <option value="Cajera">Cajera</option>
                      <option value="Encargado">Encargado</option>
                      <option value="Encargada">Encargada</option>
                      <option value="Otro">Otro cargo...</option>
                    </select>
                  </div>

                  {(!['Administrador', 'Administradora', 'Cajero', 'Cajera', 'Encargado', 'Encargada', ''].includes(userForm.cargo) || userForm.cargo === 'Otro') && (
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">
                        Especifique el cargo <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={userForm.cargo === 'Otro' ? '' : userForm.cargo}
                        onChange={(e) => setUserForm({ ...userForm, cargo: e.target.value })}
                        required
                        placeholder="Ej: Gerente"
                        className="!py-2"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Divisor */}
              <div className="border-t border-neutral-100 my-1" />

              {/* Sección: Configuración de Acceso */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider">
                  Configuración de Acceso
                </h4>

                <div>
                  <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">
                    Correo Electrónico <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="email"
                    value={userForm.correo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUserForm({ ...userForm, correo: val });
                      const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                      if (!val) {
                        setEmailError('El correo electrónico es requerido.');
                      } else if (!regex.test(val)) {
                        setEmailError('El formato de correo electrónico no es válido.');
                      } else {
                        setEmailError('');
                      }
                    }}
                    required
                    placeholder="Ej: sonia@americangiana.com"
                    disabled={!!editingUser}
                    className="!py-2"
                  />
                  {emailError && <span className="text-[10px] text-[#E31E24] font-bold block mt-1">{emailError}</span>}
                </div>
 
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col space-y-1">
                    <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">
                      Rol de Acceso <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={userForm.rol_id}
                      onChange={(e) => setUserForm({ ...userForm, rol_id: e.target.value })}
                      disabled={isEditingLastActiveAdmin}
                      className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-primary text-xs font-bold text-neutral-800 transition-all"
                      title={isEditingLastActiveAdmin ? "No se puede cambiar el rol del último administrador activo" : ""}
                    >
                      <option value="1">Administrador</option>
                      <option value="2">Encargado</option>
                    </select>
                  </div>
 
                  {editingUser && (
                    <div className="flex flex-col space-y-1">
                      <label className="text-[11px] font-semibold text-neutral-500 mb-1 block">
                        Estado de Cuenta <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={userForm.estado}
                        onChange={(e) => setUserForm({ ...userForm, estado: e.target.value })}
                        disabled={isEditingLastActiveAdmin}
                        className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:border-primary text-xs font-bold text-neutral-800 transition-all"
                        title={isEditingLastActiveAdmin ? "No se puede desactivar al último administrador activo" : ""}
                      >
                        <option value="activo">Activo</option>
                        <option value="inactivo">Inactivo</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
 
            </form>
      </Modal>

      {/* ─── MODAL: TEMPORAL PASSWORD DISPLAY ────────────────────────────────── */}
      <Modal
        isOpen={showPasswordModal}
        onClose={() => {}} // Won't be called from outside anyway due to false props below
        size="sm"
        closeOnBackdrop={false}
        closeOnEscape={false}
      >
        <div className="text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mx-auto">
            <CheckCircle size={24} />
          </div>
          
          <div>
            <h3 className="font-extrabold text-sm text-neutral-800 uppercase tracking-wide">Usuario Creado Exitosamente</h3>
            <p className="text-[10px] text-neutral-400 mt-1">Copia la siguiente contraseña temporal para compartirla con el usuario. Solo se mostrará esta vez.</p>
          </div>

          <div className="bg-neutral-50 border border-neutral-200/80 p-3 rounded-xl font-mono text-sm text-neutral-800 font-bold select-all break-all tracking-wider relative flex items-center justify-center space-x-2">
            <span>{tempPassword}</span>
          </div>

          <Button 
            onClick={() => {
              setShowPasswordModal(false);
              setTempPassword('');
            }}
            className="w-full bg-neutral-900 hover:bg-neutral-800 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
          >
            Entendido
          </Button>
        </div>
      </Modal>

      {/* ─── MODAL: RESET PASSWORD FORM ─── */}
      <Modal
        isOpen={showResetModal}
        onClose={() => !resettingUser && setShowResetModal(false)}
        title="Restablecer Contraseña"
        size="md"
        closeOnBackdrop={!resettingUser}
        closeOnEscape={!resettingUser}
        footer={
          <div className="flex justify-end space-x-2 w-full">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowResetModal(false)}
              disabled={resettingUser}
              className="py-2 px-4 rounded-xl cursor-pointer bg-white"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="form-reset-password"
              disabled={resettingUser}
              className="bg-primary hover:bg-[#C6151B] text-white py-2 px-4 rounded-xl cursor-pointer font-bold disabled:opacity-60"
            >
              {resettingUser ? 'Restableciendo...' : 'Confirmar Reseteo'}
            </Button>
          </div>
        }
      >
        <form id="form-reset-password" onSubmit={handleConfirmReset} className="space-y-4 text-xs font-semibold text-neutral-700 pt-1">
          <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-1">
            <p className="text-[11px] text-neutral-500 font-medium">Usuario objetivo:</p>
            <p className="text-sm font-bold text-neutral-900">{userForReset?.nombre} {userForReset?.apellidos}</p>
            <p className="text-xs text-neutral-500 font-mono">{userForReset?.correo}</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider">
                Nueva Contraseña
              </label>
              <button
                type="button"
                onClick={() => setResetPasswordVal(generateSecurePassword(14))}
                className="text-[10px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Sparkles size={11} />
                <span>Sugerir otra clave</span>
              </button>
            </div>
            <Input
              value={resetPasswordVal}
              onChange={(e) => setResetPasswordVal(e.target.value)}
              required
              placeholder="Contraseña nueva (mín. 12 caracteres)"
              className="!py-2 font-mono text-xs"
            />
          </div>

          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="chk-exigir-cambio"
              checked={resetExigirCambio}
              onChange={(e) => setResetExigirCambio(e.target.checked)}
              className="rounded border-neutral-300 text-primary focus:ring-primary cursor-pointer"
            />
            <label htmlFor="chk-exigir-cambio" className="text-xs font-semibold text-neutral-700 cursor-pointer">
              Exigir que el usuario cambie su contraseña al iniciar sesión
            </label>
          </div>
        </form>
      </Modal>

      {/* ─── MODAL: RESET PASSWORD SUCCESS RESULT ─── */}
      <Modal
        isOpen={showResetSuccessModal}
        onClose={() => setShowResetSuccessModal(false)}
        size="sm"
        closeOnBackdrop={false}
      >
        <div className="text-center space-y-4 py-1">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mx-auto">
            <CheckCircle size={24} />
          </div>

          <div>
            <h3 className="font-extrabold text-sm text-neutral-800 uppercase tracking-wide">Contraseña Restablecida</h3>
            <p className="text-[11px] text-neutral-500 mt-1">
              La contraseña de <strong className="text-neutral-800">{resetSuccessData.nombre}</strong> ha sido actualizada. Comparte esta clave con el usuario:
            </p>
          </div>

          <div className="bg-neutral-50 border border-neutral-200/90 p-3 rounded-xl font-mono text-sm text-neutral-900 font-bold select-all break-all tracking-wider relative flex items-center justify-between px-4">
            <span>{resetSuccessData.password}</span>
            <button
              type="button"
              onClick={handleCopyResetPass}
              className="px-2.5 py-1 bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
            >
              {copiedReset ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedReset ? 'Copiada' : 'Copiar'}</span>
            </button>
          </div>

          <Button
            onClick={() => setShowResetSuccessModal(false)}
            className="w-full bg-neutral-900 hover:bg-black text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
          >
            Aceptar y Cerrar
          </Button>
        </div>
      </Modal>

      {confirmState.isOpen && (
        <ConfirmDialog
          isOpen={confirmState.isOpen}
          onClose={closeConfirm}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          message={confirmState.message}
          confirmText={confirmState.confirmText}
          loading={confirmState.loading}
        />
      )}
    </div>
  );
};

export default UsuariosTab;