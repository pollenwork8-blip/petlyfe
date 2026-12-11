import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note } from '../../components/ui/Tag'
import { unblockUser, useCommunity } from '../../lib/community'

/** The people this account blocked in Friends, and the way back. */
export function BlockedPeople() {
  const community = useCommunity()
  if (community.blocked.length === 0) return null

  return (
    <>
      <SectionTitle>Blocked people</SectionTitle>
      <Card>
        {community.blocked.map((entry) => (
          <div className="row" style={{ padding: '4px 0' }} key={entry.id}>
            <span>{entry.name || 'A Pet Friends account'}</span>
            <Button variant="ghost" type="button" onClick={() => unblockUser(entry.id)}>
              Unblock
            </Button>
          </div>
        ))}
        <div style={{ marginTop: 8 }}>
          <Note>You do not see their posts or comments. They are not told.</Note>
        </div>
      </Card>
    </>
  )
}
