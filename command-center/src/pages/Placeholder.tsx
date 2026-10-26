import { PageHeader } from '../ds/organisms/PageHeader'

/** A page whose contents a later epic builds; the shell and the sidebar are already live. */
export function Placeholder({ title, epic }: { title: string; epic: string }) {
  return (
    <PageHeader title={title} meta={`This page is built in ${epic}.`} />
  )
}
