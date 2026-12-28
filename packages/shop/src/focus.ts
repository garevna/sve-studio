import { ref } from 'vue'

// "До відділу →" on the scheme, heard by the catalogue: the department to
// show and a stamp, so the same department asked for twice still scrolls.
// A catalogue on another page reads ?department= instead (the scheme's
// block then links there).
export const shopFocus = ref<{ department: string | null, at: number }>({ department: null, at: 0 })

export function focusDepartment (department: string | null) {
  shopFocus.value = { department, at: Date.now() }
}

export function departmentFromUrl (): string | null {
  if (typeof location === 'undefined') {
    return null
  }
  return new URLSearchParams(location.search).get('department')
}
