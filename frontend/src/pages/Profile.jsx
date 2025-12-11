import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import { patientAPI, authAPI, telegramAPI } from '../api/endpoints'
import { 
  Heart, Activity, Thermometer, Wind, Droplets, 
  Shield, Edit2, Save, X, Plus, Trash2, AlertCircle, Pill, 
  FileText, Loader2, Check, Settings, Key, UserX, Eye, EyeOff,
  Send, Link2, Unlink, Copy, CheckCircle
} from 'lucide-react'
import ConfirmModal from '../components/ConfirmModal'

export default function Profile() {
  const navigate = useNavigate()
  const { user, logout, setUser } = useAuthStore()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [editMode, setEditMode] = useState(false)
  const [editData, setEditData] = useState({})
  
  // Edit states for individual items
  const [editingItem, setEditingItem] = useState(null) // { type: 'condition'|'medication'|'allergy', id: number, data: {} }
  
  // Modal states for adding items
  const [showAddCondition, setShowAddCondition] = useState(false)
  const [showAddMedication, setShowAddMedication] = useState(false)
  const [showAddAllergy, setShowAddAllergy] = useState(false)
  const [newItem, setNewItem] = useState({})
  
  // Account settings states
  const [showAccountSettings, setShowAccountSettings] = useState(false)
  const [editingAccount, setEditingAccount] = useState(null) // 'name' | 'password' | 'delete'
  const [accountData, setAccountData] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  
  // Telegram states
  const [telegramStatus, setTelegramStatus] = useState(null)
  const [telegramCode, setTelegramCode] = useState(null)
  const [telegramLoading, setTelegramLoading] = useState(false)
  const [codeCopied, setCodeCopied] = useState(false)
  
  // Confirm modal states
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, type: null, id: null, title: '', message: '' })

  useEffect(() => {
    if (user?.id) {
      loadProfile()
      loadTelegramStatus()
    }
  }, [user?.id])

  const loadProfile = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await patientAPI.getProfile(user.id)
      setProfile(response.data)
      setEditData({
        firstName: response.data.firstName || '',
        lastName: response.data.lastName || '',
        dob: response.data.dob ? new Date(response.data.dob).toISOString().split('T')[0] : '',
        gender: response.data.gender || '',
        ...response.data.vitals,
      })
    } catch (err) {
      setError('Failed to load profile')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      
      // Update name via auth API if changed
      if (editData.firstName !== profile?.firstName || editData.lastName !== profile?.lastName) {
        const response = await authAPI.updateProfile({
          firstName: editData.firstName,
          lastName: editData.lastName,
        })
        setUser(response.data.user)
      }
      
      // Update profile data (dob, gender, vitals)
      await patientAPI.updateProfile(user.id, {
        dob: editData.dob || null,
        gender: editData.gender || null,
        last_temp: editData.temperature || null,
        last_hr: editData.heartRate || null,
        last_bp_systolic: editData.systolicBp || null,
        last_bp_diastolic: editData.diastolicBp || null,
        last_rr: editData.respiratoryRate || null,
        last_o2: editData.oxygenSaturation || null,
      })
      
      setSuccess('Profile updated successfully')
      await loadProfile()
      setEditMode(false)
    } catch (err) {
      setError('Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  // === Conditions ===
  const handleAddCondition = async () => {
    if (!newItem.conditionName?.trim()) return
    try {
      await patientAPI.addCondition(user.id, { conditionName: newItem.conditionName })
      setNewItem({})
      setShowAddCondition(false)
      loadProfile()
    } catch (err) {
      setError('Failed to add condition')
    }
  }

  const handleEditCondition = (item) => {
    setEditingItem({ type: 'condition', id: item.id, data: { conditionName: item.name } })
  }

  const handleSaveCondition = async () => {
    if (!editingItem?.data.conditionName?.trim()) return
    try {
      await patientAPI.updateCondition(user.id, editingItem.id, { conditionName: editingItem.data.conditionName })
      setEditingItem(null)
      loadProfile()
    } catch (err) {
      setError('Failed to update condition')
    }
  }

  const handleRemoveCondition = async (id) => {
    try {
      await patientAPI.removeCondition(user.id, id)
      loadProfile()
    } catch (err) {
      setError('Failed to remove condition')
    }
  }
  
  const confirmRemoveCondition = (id) => {
    setConfirmModal({
      isOpen: true,
      type: 'condition',
      id,
      title: 'Remove Condition',
      message: 'Are you sure you want to remove this medical condition from your records?'
    })
  }

  // === Medications ===
  const handleAddMedication = async () => {
    if (!newItem.medicationName?.trim()) return
    try {
      await patientAPI.addMedication(user.id, newItem)
      setNewItem({})
      setShowAddMedication(false)
      loadProfile()
    } catch (err) {
      setError('Failed to add medication')
    }
  }

  const handleEditMedication = (item) => {
    setEditingItem({ 
      type: 'medication', 
      id: item.id, 
      data: { medicationName: item.name, dosage: item.dosage || '', frequency: item.frequency || '' } 
    })
  }

  const handleSaveMedication = async () => {
    if (!editingItem?.data.medicationName?.trim()) return
    try {
      await patientAPI.updateMedication(user.id, editingItem.id, editingItem.data)
      setEditingItem(null)
      loadProfile()
    } catch (err) {
      setError('Failed to update medication')
    }
  }

  const handleRemoveMedication = async (id) => {
    try {
      await patientAPI.removeMedication(user.id, id)
      loadProfile()
    } catch (err) {
      setError('Failed to remove medication')
    }
  }
  
  const confirmRemoveMedication = (id) => {
    setConfirmModal({
      isOpen: true,
      type: 'medication',
      id,
      title: 'Remove Medication',
      message: 'Are you sure you want to remove this medication from your records?'
    })
  }

  // === Allergies ===
  const handleAddAllergy = async () => {
    if (!newItem.allergen?.trim()) return
    try {
      await patientAPI.addAllergy(user.id, newItem)
      setNewItem({})
      setShowAddAllergy(false)
      loadProfile()
    } catch (err) {
      setError('Failed to add allergy')
    }
  }

  const handleEditAllergy = (item) => {
    setEditingItem({ 
      type: 'allergy', 
      id: item.id, 
      data: { allergen: item.allergen, reaction: item.reaction || '', severity: item.severity || 'moderate' } 
    })
  }

  const handleSaveAllergy = async () => {
    if (!editingItem?.data.allergen?.trim()) return
    try {
      await patientAPI.updateAllergy(user.id, editingItem.id, editingItem.data)
      setEditingItem(null)
      loadProfile()
    } catch (err) {
      setError('Failed to update allergy')
    }
  }

  const handleRemoveAllergy = async (id) => {
    try {
      await patientAPI.removeAllergy(user.id, id)
      loadProfile()
    } catch (err) {
      setError('Failed to remove allergy')
    }
  }
  
  const confirmRemoveAllergy = (id) => {
    setConfirmModal({
      isOpen: true,
      type: 'allergy',
      id,
      title: 'Remove Allergy',
      message: 'Are you sure you want to remove this allergy from your records?'
    })
  }

  // === Telegram ===
  const loadTelegramStatus = async () => {
    try {
      const response = await telegramAPI.getStatus()
      setTelegramStatus(response.data)
    } catch (err) {
      console.error('Failed to load Telegram status:', err)
    }
  }

  const handleGenerateTelegramCode = async () => {
    try {
      setTelegramLoading(true)
      const response = await telegramAPI.generateCode()
      setTelegramCode(response.data)
      setSuccess('Code generated! Use it in Telegram bot.')
    } catch (err) {
      setError('Failed to generate code')
    } finally {
      setTelegramLoading(false)
    }
  }

  const handleUnlinkTelegram = async () => {
    try {
      setTelegramLoading(true)
      await telegramAPI.unlink()
      setTelegramStatus({ linked: false })
      setTelegramCode(null)
      setSuccess('Telegram account unlinked')
    } catch (err) {
      setError('Failed to unlink Telegram')
    } finally {
      setTelegramLoading(false)
    }
  }
  
  const confirmUnlinkTelegram = () => {
    setConfirmModal({
      isOpen: true,
      type: 'telegram',
      id: null,
      title: 'Unlink Telegram',
      message: 'Are you sure you want to unlink your Telegram account? You will no longer be able to use the Telegram bot for triage sessions.'
    })
  }

  const copyCode = () => {
    if (telegramCode?.code) {
      navigator.clipboard.writeText(`/link ${telegramCode.code}`)
      setCodeCopied(true)
      setTimeout(() => setCodeCopied(false), 2000)
    }
  }

  // === Account Settings ===
  const handleChangePassword = async () => {
    if (!accountData.currentPassword || !accountData.newPassword) {
      setError('Both current and new password are required')
      return
    }
    if (accountData.newPassword.length < 6) {
      setError('New password must be at least 6 characters')
      return
    }
    if (accountData.newPassword !== accountData.confirmPassword) {
      setError('New passwords do not match')
      return
    }
    try {
      setSaving(true)
      await authAPI.changePassword(accountData.currentPassword, accountData.newPassword)
      setSuccess('Password changed successfully')
      setEditingAccount(null)
      setAccountData({})
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to change password')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteAccount = async () => {
    if (!accountData.deletePassword) {
      setError('Password is required to delete account')
      return
    }
    if (accountData.deleteConfirm !== 'DELETE') {
      setError('Please type DELETE to confirm')
      return
    }
    try {
      setSaving(true)
      await authAPI.deleteAccount(accountData.deletePassword)
      logout()
      navigate('/login')
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete account')
      setSaving(false)
    }
  }

  // Handle confirm modal actions
  const handleConfirmAction = () => {
    switch (confirmModal.type) {
      case 'condition':
        handleRemoveCondition(confirmModal.id)
        break
      case 'medication':
        handleRemoveMedication(confirmModal.id)
        break
      case 'allergy':
        handleRemoveAllergy(confirmModal.id)
        break
      case 'telegram':
        handleUnlinkTelegram()
        break
    }
    setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' })
  }

  // Clear messages after timeout
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(null), 3000)
      return () => clearTimeout(timer)
    }
  }, [success])

  if (loading) {
    return (
      <div className="container-mobile flex items-center justify-center py-16">
        <div className="text-center">
          <div className="w-10 h-10 border-3 border-teal-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-500 dark:text-slate-400 text-sm">Loading profile...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container-mobile space-y-6 pb-8">
      {/* Error Banner */}
      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl p-4 flex gap-3">
          <AlertCircle size={18} className="text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-rose-700 dark:text-rose-300 text-sm">{error}</p>
          </div>
          <button onClick={() => setError(null)} className="text-rose-500">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Success Banner */}
      {success && (
        <div className="bg-green-50 dark:bg-green-950/50 border border-green-200 dark:border-green-900 rounded-xl p-4 flex gap-3">
          <Check size={18} className="text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-green-700 dark:text-green-300 text-sm">{success}</p>
          </div>
        </div>
      )}

      {/* Profile Header */}
      <div className="card">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-gradient-to-br from-teal-500 to-teal-700 rounded-2xl flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-teal-500/20">
              {profile?.firstName?.[0]}{profile?.lastName?.[0]}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {profile?.firstName} {profile?.lastName}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-sm">{profile?.email}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="badge badge-success text-xs">
                  <Shield size={10} className="mr-1" />
                  {profile?.role || 'Patient'}
                </span>
                {profile?.age && (
                  <span className="badge bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs">
                    {profile.age} years old
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={() => editMode ? handleSave() : setEditMode(true)}
            disabled={saving}
            className={editMode ? 'btn-primary text-sm px-4' : 'p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg'}
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : editMode ? <><Save size={16} className="mr-1" /> Save</> : <Edit2 size={18} className="text-slate-500" />}
          </button>
        </div>

        {editMode && (
          <button onClick={() => setEditMode(false)} className="text-slate-500 text-sm hover:text-slate-700 mb-4">
            <X size={14} className="inline mr-1" /> Cancel editing
          </button>
        )}

        {/* Demographics */}
        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-700">
          {/* Name fields - only show in edit mode */}
          {editMode && (
            <>
              <div>
                <label className="label">First Name</label>
                <input
                  type="text"
                  value={editData.firstName || ''}
                  onChange={(e) => setEditData({ ...editData, firstName: e.target.value })}
                  className="input-field text-sm"
                  placeholder="First name"
                />
              </div>
              <div>
                <label className="label">Last Name</label>
                <input
                  type="text"
                  value={editData.lastName || ''}
                  onChange={(e) => setEditData({ ...editData, lastName: e.target.value })}
                  className="input-field text-sm"
                  placeholder="Last name"
                />
              </div>
            </>
          )}
          <div>
            <label className="label">Date of Birth</label>
            {editMode ? (
              <input
                type="date"
                value={editData.dob || ''}
                onChange={(e) => setEditData({ ...editData, dob: e.target.value })}
                className="input-field text-sm"
              />
            ) : (
              <p className="text-slate-900 dark:text-slate-100">
                {profile?.dob ? new Date(profile.dob).toLocaleDateString() : 'Not set'}
              </p>
            )}
          </div>
          <div>
            <label className="label">Gender</label>
            {editMode ? (
              <select
                value={editData.gender || ''}
                onChange={(e) => setEditData({ ...editData, gender: e.target.value })}
                className="input-field text-sm"
              >
                <option value="">Select...</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            ) : (
              <p className="text-slate-900 dark:text-slate-100 capitalize">
                {profile?.gender || 'Not set'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Vitals Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">
            <Heart size={18} className="inline mr-2 text-rose-500" />
            Latest Vitals
          </h3>
          <span className="text-xs text-slate-500">Used for ML triage prediction</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <VitalCard
            icon={Heart}
            label="Heart Rate"
            value={editMode ? editData.heartRate : profile?.vitals?.heartRate}
            unit="bpm"
            color="rose"
            editMode={editMode}
            onChange={(v) => setEditData({ ...editData, heartRate: v })}
            normal="60-100"
          />
          <VitalCard
            icon={Activity}
            label="Blood Pressure"
            value={editMode ? `${editData.systolicBp || ''}/${editData.diastolicBp || ''}` : 
              (profile?.vitals?.systolicBp ? `${profile.vitals.systolicBp}/${profile.vitals.diastolicBp}` : null)}
            unit="mmHg"
            color="orange"
            editMode={editMode}
            isBp
            onChangeSystolic={(v) => setEditData({ ...editData, systolicBp: v })}
            onChangeDiastolic={(v) => setEditData({ ...editData, diastolicBp: v })}
            systolicValue={editData.systolicBp}
            diastolicValue={editData.diastolicBp}
            normal="<120/80"
          />
          <VitalCard
            icon={Thermometer}
            label="Temperature"
            value={editMode ? editData.temperature : profile?.vitals?.temperature}
            unit="°F"
            color="amber"
            editMode={editMode}
            onChange={(v) => setEditData({ ...editData, temperature: v })}
            normal="97.0-99.0"
          />
          <VitalCard
            icon={Wind}
            label="Respiratory Rate"
            value={editMode ? editData.respiratoryRate : profile?.vitals?.respiratoryRate}
            unit="/min"
            color="sky"
            editMode={editMode}
            onChange={(v) => setEditData({ ...editData, respiratoryRate: v })}
            normal="12-20"
          />
          <VitalCard
            icon={Droplets}
            label="O₂ Saturation"
            value={editMode ? editData.oxygenSaturation : profile?.vitals?.oxygenSaturation}
            unit="%"
            color="teal"
            editMode={editMode}
            onChange={(v) => setEditData({ ...editData, oxygenSaturation: v })}
            normal="95-100"
          />
        </div>
      </div>

      {/* Medical History */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">
            <FileText size={18} className="inline mr-2 text-purple-500" />
            Medical History
          </h3>
          <button
            onClick={() => setShowAddCondition(true)}
            className="text-teal-600 dark:text-teal-400 text-sm font-semibold flex items-center gap-1 hover:text-teal-700"
          >
            <Plus size={16} /> Add
          </button>
        </div>

        {showAddCondition && (
          <div className="card mb-3 border-teal-200 dark:border-teal-800">
            <input
              type="text"
              placeholder="Condition name (e.g., Diabetes Type 2)"
              value={newItem.conditionName || ''}
              onChange={(e) => setNewItem({ ...newItem, conditionName: e.target.value })}
              className="input-field text-sm mb-2"
              autoFocus
            />
            <div className="flex gap-2">
              <button onClick={handleAddCondition} className="btn-primary text-sm px-4">Add</button>
              <button onClick={() => { setShowAddCondition(false); setNewItem({}) }} className="btn-secondary text-sm px-4">Cancel</button>
            </div>
          </div>
        )}

        {profile?.medicalHistory?.length > 0 ? (
          <div className="space-y-2">
            {profile.medicalHistory.map((item) => (
              <div key={item.id} className="card group py-3">
                {editingItem?.type === 'condition' && editingItem.id === item.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editingItem.data.conditionName}
                      onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, conditionName: e.target.value } })}
                      className="input-field text-sm flex-1"
                      autoFocus
                    />
                    <button onClick={handleSaveCondition} className="p-2 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded-lg">
                      <Check size={16} />
                    </button>
                    <button onClick={() => setEditingItem(null)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                      {item.date && <p className="text-xs text-slate-500">{new Date(item.date).toLocaleDateString()}</p>}
                    </div>
                    <div className="flex items-center gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEditCondition(item)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => confirmRemoveCondition(item.id)} className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400 text-sm card py-6 text-center">No medical conditions recorded</p>
        )}
      </div>

      {/* Medications */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">
            <Pill size={18} className="inline mr-2 text-blue-500" />
            Current Medications
          </h3>
          <button
            onClick={() => setShowAddMedication(true)}
            className="text-teal-600 dark:text-teal-400 text-sm font-semibold flex items-center gap-1 hover:text-teal-700"
          >
            <Plus size={16} /> Add
          </button>
        </div>

        {showAddMedication && (
          <div className="card mb-3 border-teal-200 dark:border-teal-800">
            <input
              type="text"
              placeholder="Medication name"
              value={newItem.medicationName || ''}
              onChange={(e) => setNewItem({ ...newItem, medicationName: e.target.value })}
              className="input-field text-sm mb-2"
              autoFocus
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input
                type="text"
                placeholder="Dosage (e.g., 500mg)"
                value={newItem.dosage || ''}
                onChange={(e) => setNewItem({ ...newItem, dosage: e.target.value })}
                className="input-field text-sm"
              />
              <input
                type="text"
                placeholder="Frequency (e.g., twice daily)"
                value={newItem.frequency || ''}
                onChange={(e) => setNewItem({ ...newItem, frequency: e.target.value })}
                className="input-field text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button onClick={handleAddMedication} className="btn-primary text-sm px-4">Add</button>
              <button onClick={() => { setShowAddMedication(false); setNewItem({}) }} className="btn-secondary text-sm px-4">Cancel</button>
            </div>
          </div>
        )}

        {profile?.medications?.length > 0 ? (
          <div className="space-y-2">
            {profile.medications.map((item) => (
              <div key={item.id} className="card group py-3">
                {editingItem?.type === 'medication' && editingItem.id === item.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editingItem.data.medicationName}
                      onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, medicationName: e.target.value } })}
                      className="input-field text-sm"
                      placeholder="Medication name"
                      autoFocus
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editingItem.data.dosage}
                        onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, dosage: e.target.value } })}
                        className="input-field text-sm"
                        placeholder="Dosage"
                      />
                      <input
                        type="text"
                        value={editingItem.data.frequency}
                        onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, frequency: e.target.value } })}
                        className="input-field text-sm"
                        placeholder="Frequency"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleSaveMedication} className="btn-primary text-sm px-4">Save</button>
                      <button onClick={() => setEditingItem(null)} className="btn-secondary text-sm px-4">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {[item.dosage, item.frequency].filter(Boolean).join(' • ') || 'No details'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEditMedication(item)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => confirmRemoveMedication(item.id)} className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400 text-sm card py-6 text-center">No medications recorded</p>
        )}
      </div>

      {/* Allergies */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">
            <AlertCircle size={18} className="inline mr-2 text-rose-500" />
            Allergies
          </h3>
          <button
            onClick={() => setShowAddAllergy(true)}
            className="text-teal-600 dark:text-teal-400 text-sm font-semibold flex items-center gap-1 hover:text-teal-700"
          >
            <Plus size={16} /> Add
          </button>
        </div>

        {showAddAllergy && (
          <div className="card mb-3 border-teal-200 dark:border-teal-800">
            <input
              type="text"
              placeholder="Allergen (e.g., Penicillin)"
              value={newItem.allergen || ''}
              onChange={(e) => setNewItem({ ...newItem, allergen: e.target.value })}
              className="input-field text-sm mb-2"
              autoFocus
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input
                type="text"
                placeholder="Reaction (e.g., Rash)"
                value={newItem.reaction || ''}
                onChange={(e) => setNewItem({ ...newItem, reaction: e.target.value })}
                className="input-field text-sm"
              />
              <select
                value={newItem.severity || 'moderate'}
                onChange={(e) => setNewItem({ ...newItem, severity: e.target.value })}
                className="input-field text-sm"
              >
                <option value="mild">Mild</option>
                <option value="moderate">Moderate</option>
                <option value="severe">Severe</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button onClick={handleAddAllergy} className="btn-primary text-sm px-4">Add</button>
              <button onClick={() => { setShowAddAllergy(false); setNewItem({}) }} className="btn-secondary text-sm px-4">Cancel</button>
            </div>
          </div>
        )}

        {profile?.allergies?.length > 0 ? (
          <div className="space-y-2">
            {profile.allergies.map((item) => (
              <div key={item.id} className="card group py-3">
                {editingItem?.type === 'allergy' && editingItem.id === item.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editingItem.data.allergen}
                      onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, allergen: e.target.value } })}
                      className="input-field text-sm"
                      placeholder="Allergen"
                      autoFocus
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editingItem.data.reaction}
                        onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, reaction: e.target.value } })}
                        className="input-field text-sm"
                        placeholder="Reaction"
                      />
                      <select
                        value={editingItem.data.severity}
                        onChange={(e) => setEditingItem({ ...editingItem, data: { ...editingItem.data, severity: e.target.value } })}
                        className="input-field text-sm"
                      >
                        <option value="mild">Mild</option>
                        <option value="moderate">Moderate</option>
                        <option value="severe">Severe</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleSaveAllergy} className="btn-primary text-sm px-4">Save</button>
                      <button onClick={() => setEditingItem(null)} className="btn-secondary text-sm px-4">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={`badge ${
                        item.severity === 'severe' ? 'badge-danger' :
                        item.severity === 'moderate' ? 'badge-warning' : 'badge-info'
                      } text-xs`}>
                        {item.severity}
                      </span>
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.allergen}</p>
                        {item.reaction && <p className="text-xs text-slate-500">{item.reaction}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEditAllergy(item)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => confirmRemoveAllergy(item.id)} className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 dark:text-slate-400 text-sm card py-6 text-center">No allergies recorded</p>
        )}
      </div>

      {/* Telegram Integration Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">
            <Send size={18} className="inline mr-2 text-sky-500" />
            Telegram Bot
          </h3>
        </div>

        <div className="card">
          {telegramStatus?.linked ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-sky-500 to-blue-600 rounded-xl flex items-center justify-center text-white">
                  <Send size={24} />
                </div>
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <CheckCircle size={16} className="text-green-500" />
                    Connected
                  </p>
                  <p className="text-sm text-slate-500">
                    @{telegramStatus.username || 'Telegram User'}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Your Telegram account is linked. You can do triage sessions directly in Telegram and data will sync automatically.
              </p>
              <button
                onClick={confirmUnlinkTelegram}
                disabled={telegramLoading}
                className="text-rose-600 dark:text-rose-400 text-sm font-medium flex items-center gap-2 hover:text-rose-700"
              >
                {telegramLoading ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
                Unlink Telegram
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-700 dark:to-slate-800 rounded-xl flex items-center justify-center text-slate-500">
                  <Send size={24} />
                </div>
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">Not Connected</p>
                  <p className="text-sm text-slate-500">Link your Telegram to chat with the bot</p>
                </div>
              </div>

              {telegramCode ? (
                <div className="bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 rounded-xl p-4 space-y-3">
                  <p className="text-sm text-sky-800 dark:text-sky-200 font-medium">Your Link Code:</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 bg-white dark:bg-slate-800 px-4 py-3 rounded-lg font-mono text-lg text-center border border-sky-200 dark:border-sky-800">
                      {telegramCode.code}
                    </code>
                    <button
                      onClick={copyCode}
                      className="p-3 bg-sky-100 dark:bg-sky-900/50 hover:bg-sky-200 dark:hover:bg-sky-800 rounded-lg text-sky-700 dark:text-sky-300 transition-colors"
                      title="Copy command"
                    >
                      {codeCopied ? <CheckCircle size={20} /> : <Copy size={20} />}
                    </button>
                  </div>
                  <div className="text-sm text-sky-700 dark:text-sky-300 space-y-1">
                    <p className="font-medium">Instructions:</p>
                    <ol className="list-decimal list-inside space-y-1 text-sky-600 dark:text-sky-400">
                      <li>Open Telegram and find <strong>@TriageAIBot</strong></li>
                      <li>Start a chat with the bot</li>
                      <li>Send: <code className="bg-sky-100 dark:bg-sky-900 px-1 rounded">/link {telegramCode.code}</code></li>
                    </ol>
                  </div>
                  <p className="text-xs text-sky-500">Code expires in 10 minutes</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Connect your Telegram account to:
                  </p>
                  <ul className="text-sm text-slate-500 space-y-1">
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-teal-500" />
                      Do triage sessions via Telegram chat
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-teal-500" />
                      Get your medical profile synced
                    </li>
                    <li className="flex items-center gap-2">
                      <Check size={14} className="text-teal-500" />
                      View history from anywhere
                    </li>
                  </ul>
                  <button
                    onClick={handleGenerateTelegramCode}
                    disabled={telegramLoading}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                  >
                    {telegramLoading ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <>
                        <Link2 size={18} />
                        Generate Link Code
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Account Settings Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">
            <Settings size={18} className="inline mr-2 text-slate-500" />
            Account Settings
          </h3>
        </div>

        <div className="space-y-2">
          {/* Change Password */}
          <div className="card py-4">
            {editingAccount === 'password' ? (
              <div className="space-y-3">
                <h4 className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Key size={16} /> Change Password
                </h4>
                <div className="space-y-2">
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Current Password"
                      value={accountData.currentPassword || ''}
                      onChange={(e) => setAccountData({ ...accountData, currentPassword: e.target.value })}
                      className="input-field text-sm pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="New Password (min 6 characters)"
                    value={accountData.newPassword || ''}
                    onChange={(e) => setAccountData({ ...accountData, newPassword: e.target.value })}
                    className="input-field text-sm"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Confirm New Password"
                    value={accountData.confirmPassword || ''}
                    onChange={(e) => setAccountData({ ...accountData, confirmPassword: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button onClick={handleChangePassword} disabled={saving} className="btn-primary text-sm px-4">
                    {saving ? <Loader2 size={14} className="animate-spin" /> : 'Change Password'}
                  </button>
                  <button onClick={() => { setEditingAccount(null); setAccountData({}); setShowPassword(false) }} className="btn-secondary text-sm px-4">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Key size={18} className="text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">Password</p>
                    <p className="text-sm text-slate-500">••••••••</p>
                  </div>
                </div>
                <button
                  onClick={() => setEditingAccount('password')}
                  className="text-teal-600 dark:text-teal-400 text-sm font-medium hover:text-teal-700"
                >
                  Change
                </button>
              </div>
            )}
          </div>

          {/* Delete Account */}
          <div className="card py-4 border-rose-200 dark:border-rose-900/50">
            {editingAccount === 'delete' ? (
              <div className="space-y-3">
                <h4 className="font-medium text-rose-600 dark:text-rose-400 flex items-center gap-2">
                  <UserX size={16} /> Delete Account
                </h4>
                <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-lg p-3">
                  <p className="text-rose-700 dark:text-rose-300 text-sm">
                    <strong>Warning:</strong> This action is permanent and cannot be undone. 
                    All your data including medical history, vitals, medications, allergies, 
                    and triage history will be permanently deleted.
                  </p>
                </div>
                <div className="space-y-2">
                  <input
                    type="password"
                    placeholder="Enter your password to confirm"
                    value={accountData.deletePassword || ''}
                    onChange={(e) => setAccountData({ ...accountData, deletePassword: e.target.value })}
                    className="input-field text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Type DELETE to confirm"
                    value={accountData.deleteConfirm || ''}
                    onChange={(e) => setAccountData({ ...accountData, deleteConfirm: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleDeleteAccount}
                    disabled={saving || accountData.deleteConfirm !== 'DELETE'}
                    className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-sm px-4 py-2 rounded-lg"
                  >
                    {saving ? <Loader2 size={14} className="animate-spin" /> : 'Delete My Account'}
                  </button>
                  <button onClick={() => { setEditingAccount(null); setAccountData({}) }} className="btn-secondary text-sm px-4">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <UserX size={18} className="text-rose-500" />
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">Delete Account</p>
                    <p className="text-sm text-slate-500">Permanently remove your account and all data</p>
                  </div>
                </div>
                <button
                  onClick={() => setEditingAccount('delete')}
                  className="text-rose-600 dark:text-rose-400 text-sm font-medium hover:text-rose-700"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' })}
        onConfirm={handleConfirmAction}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Remove"
        variant="danger"
      />
    </div>
  )
}

// Vital Card Component
function VitalCard({ icon: Icon, label, value, unit, color, editMode, onChange, isBp, onChangeSystolic, onChangeDiastolic, systolicValue, diastolicValue, normal }) {
  const colorClasses = {
    rose: 'from-rose-50 to-rose-100 dark:from-rose-900/20 dark:to-rose-900/30 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800',
    orange: 'from-orange-50 to-orange-100 dark:from-orange-900/20 dark:to-orange-900/30 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800',
    amber: 'from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-900/30 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
    sky: 'from-sky-50 to-sky-100 dark:from-sky-900/20 dark:to-sky-900/30 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-800',
    teal: 'from-teal-50 to-teal-100 dark:from-teal-900/20 dark:to-teal-900/30 text-teal-600 dark:text-teal-400 border-teal-200 dark:border-teal-800',
  }

  return (
    <div className={`bg-gradient-to-br ${colorClasses[color]} rounded-xl p-4 border`}>
      <Icon size={20} className="mb-2 opacity-80" />
      <p className="text-xs opacity-70 font-medium">{label}</p>
      
      {editMode ? (
        isBp ? (
          <div className="flex items-center gap-1 mt-1">
            <input
              type="number"
              placeholder="120"
              value={systolicValue || ''}
              onChange={(e) => onChangeSystolic(e.target.value ? parseInt(e.target.value) : null)}
              className="w-14 px-2 py-1 rounded text-sm bg-white dark:bg-slate-800 border border-current/20"
            />
            <span>/</span>
            <input
              type="number"
              placeholder="80"
              value={diastolicValue || ''}
              onChange={(e) => onChangeDiastolic(e.target.value ? parseInt(e.target.value) : null)}
              className="w-14 px-2 py-1 rounded text-sm bg-white dark:bg-slate-800 border border-current/20"
            />
          </div>
        ) : (
          <input
            type="number"
            step={label === 'Temperature' ? '0.1' : '1'}
            placeholder="--"
            value={value || ''}
            onChange={(e) => onChange(e.target.value ? parseFloat(e.target.value) : null)}
            className="w-full px-2 py-1 rounded text-sm mt-1 bg-white dark:bg-slate-800 border border-current/20"
          />
        )
      ) : (
        <p className="text-2xl font-bold mt-1">{value || '--'}</p>
      )}
      
      <p className="text-xs opacity-60 mt-1">{editMode ? `Normal: ${normal}` : unit}</p>
    </div>
  )
}
