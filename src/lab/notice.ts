import { createContext, useContext } from 'react'

export const NoticeContext = createContext<(message: string | null) => void>(
  () => {},
)

export const useNotice = () => useContext(NoticeContext)

export const PICTURE_FAILED =
  'The picture did not load. Check your connection and pick the story again.'
