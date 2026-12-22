import { invalidResponse, isLessonFields, isStatus, request } from '../booking'
import type { LessonFields, ReservationStatus } from '../booking'

export type StaffRole = 'admin' | 'instructor'

export interface StaffAccount {
  id: number
  username: string
  displayName: string
  role: StaffRole
  active: boolean
  createdAt: string
}

// Admins receive every field; instructors only get what is needed to run the lesson (no email, no price).
export interface StaffReservation extends LessonFields {
  id: string
  status: ReservationStatus
  adminNote: string
  deliveredAt: string | null
  createdAt?: string
  email?: string
  lessonPrice?: number
  staffId?: number | null
  staffName?: string | null
  updatedAt?: string
  // Lesson notes: instructors and admins.
  progress?: string
  age?: string
  neededEquipment?: string
  // Money: admins only.
  liftAmount?: number
  equipmentAmount?: number
  clothingAmount?: number
  discountAmount?: number
  totalAmount?: number
  instructorFee?: number | null
  instructorFeeAmount?: number
  deposit?: number
  balance?: number
  paidTotal?: number
}

export interface NotifySettings {
  emailEnabled: boolean
  emailTo: string
  smtpHost: string
  smtpPort: number
  smtpSecure: SmtpSecure
  smtpUser: string
  smtpPasswordSet: boolean
  sheetEnabled: boolean
  sheetUrl: string
  sheetSecretSet: boolean
  emailLast: string
  sheetLast: string
  customHolidays: CustomHoliday[]
}

export interface CustomHoliday {
  date: string
  name: string
}

export type SmtpSecure = 'ssl' | 'tls' | 'none'

export interface NotifySettingsEdit {
  emailEnabled: boolean
  emailTo: string
  smtpHost: string
  smtpPort: number
  smtpSecure: SmtpSecure
  smtpUser: string
  // Left empty, the stored passwords and secrets are kept.
  smtpPassword: string
  sheetEnabled: boolean
  sheetUrl: string
  sheetSecret: string
  customHolidays: CustomHoliday[]
}

export interface AdminState {
  staff: StaffAccount | null
  setupNeeded: boolean
  reservations: StaffReservation[]
  staffList: StaffAccount[]
  // Only admins receive the notification settings.
  settings: NotifySettings | null
}

export interface ReservationEdit extends LessonFields {
  id: string
  email: string
  status: ReservationStatus
  adminNote: string
  progress: string
  age: string
  neededEquipment: string
  liftAmount: number
  equipmentAmount: number
  clothingAmount: number
  discountAmount: number
  instructorFee: number | null
  deposit: number
  balance: number
}

function isStaffAccount(value: unknown): value is StaffAccount {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'number' && typeof item.username === 'string' && typeof item.displayName === 'string'
    && (item.role === 'admin' || item.role === 'instructor') && typeof item.active === 'boolean' && typeof item.createdAt === 'string'
}

function isStaffReservation(value: unknown): value is StaffReservation {
  if (!isLessonFields(value)) return false
  const item = value as unknown as Record<string, unknown>
  return typeof item.id === 'string' && isStatus(item.status) && typeof item.adminNote === 'string'
    && (item.deliveredAt === null || typeof item.deliveredAt === 'string')
}

function isNotifySettings(value: unknown): value is NotifySettings {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.emailEnabled === 'boolean' &&   typeof item.emailTo === 'string'
    && typeof item.smtpHost === 'string' && typeof item.smtpPort === 'number' && (item.smtpSecure === 'ssl' || item.smtpSecure === 'tls' || item.smtpSecure === 'none')
    && typeof item.smtpUser === 'string' && typeof item.smtpPasswordSet === 'boolean'
    && typeof item.sheetEnabled === 'boolean' && typeof item.sheetUrl === 'string' && typeof item.sheetSecretSet === 'boolean'
    && typeof item.emailLast === 'string' && typeof item.sheetLast === 'string'
    && Array.isArray(item.customHolidays) && item.customHolidays.every(holiday => typeof holiday === 'object' && holiday !== null
      && typeof holiday.date === 'string' && typeof holiday.name === 'string')
}

function toState(data: Record<string, unknown>): AdminState {
  const { staff, setupNeeded, reservations, staffList, settings } = data
  if ((staff !== null && !isStaffAccount(staff)) || typeof setupNeeded !== 'boolean'
    || !Array.isArray(reservations) || !reservations.every(isStaffReservation)
    || !Array.isArray(staffList) || !staffList.every(isStaffAccount)
    || (settings !== null && !isNotifySettings(settings))) throw invalidResponse()
  return { staff, setupNeeded, reservations, staffList, settings }
}

export async function fetchAdminState() {
  return toState(await request('admin.php'))
}

async function act(action: string, body: Record<string, unknown> = {}) {
  return toState(await request('admin.php', { action, ...body }))
}

export const setupAdmin = (input: { setupKey: string; username: string; displayName: string; password: string }) => act('setup', input)
export const staffLogin = (username: string, password: string) => act('login', { username, password })
export const staffLogout = () => act('logout')
export const changePassword = (currentPassword: string, newPassword: string) => act('change_password', { currentPassword, newPassword })
export const updateReservation = (edit: ReservationEdit) => act('update_reservation', { ...edit })
export const assignReservation = (id: string, staffId: number | null) => act('assign', { id, staffId })
export const createInstructor = (input: { username: string; displayName: string; password: string }) => act('create_staff', input)
export const updateInstructor = (id: number, changes: { displayName?: string; password?: string; active?: boolean }) => act('update_staff', { id, ...changes })
export const saveNotifySettings = (settings: NotifySettingsEdit) => act('save_settings', { ...settings })
export const sendTestNotification = () => act('test_notify')
