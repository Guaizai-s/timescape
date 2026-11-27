import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, UserIcon, UsersIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PERSONAL_SPACE_ID, SHARED_SPACES } from "@/data/shared"

export type MemberFilter = "all" | "self" | string

interface SpaceSwitcherProps {
  spaceId: string
  memberFilter: MemberFilter
  onSpaceChange: (spaceId: string) => void
  onMemberFilterChange: (filter: MemberFilter) => void
}

export function SpaceSwitcher({
  spaceId,
  memberFilter,
  onSpaceChange,
  onMemberFilterChange,
}: SpaceSwitcherProps) {
  const activeSpace =
    SHARED_SPACES.find((s) => s.id === spaceId) || SHARED_SPACES[0]
  const isShared = activeSpace.id !== PERSONAL_SPACE_ID
  const activeMember =
    memberFilter !== "all" && memberFilter !== "self"
      ? activeSpace.members.find((m) => m.id === memberFilter)
      : null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label="切换日程空间"
            className="glass-pill-surface pointer-events-auto h-10 max-w-44 gap-1.5 rounded-full px-3 text-xs font-semibold sm:max-w-56"
          />
        }
      >
        {isShared ? (
          <UsersIcon className="size-3.5 shrink-0 text-primary" />
        ) : (
          <UserIcon className="size-3.5 shrink-0 text-primary" />
        )}
        <span className="truncate">
          {isShared && memberFilter === "self"
            ? "仅看自己"
            : activeMember
              ? `${activeMember.name}的日程`
              : activeSpace.name}
        </span>
        <ChevronDownIcon className="size-3.5 shrink-0 opacity-60" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-60 rounded-2xl p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
            日程空间
          </DropdownMenuLabel>
          {SHARED_SPACES.map((space) => {
            const selected = space.id === activeSpace.id
            return (
              <DropdownMenuItem
                key={space.id}
                onClick={() => {
                  onSpaceChange(space.id)
                  onMemberFilterChange("all")
                }}
                className="flex items-start gap-2 rounded-xl px-2.5 py-2"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-xs font-semibold text-foreground">
                    {space.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {space.description}
                  </span>
                </div>
                {selected && <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-primary" />}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>

        {isShared && (
          <>
            <DropdownMenuSeparator />
            <div className="flex flex-col gap-2 px-2 py-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                成员筛选
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onMemberFilterChange("all")}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    memberFilter === "all"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  全部成员
                </button>
                <button
                  type="button"
                  onClick={() => onMemberFilterChange("self")}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    memberFilter === "self"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  仅看自己
                </button>
                {activeSpace.members
                  .filter((m) => m.id !== "self")
                  .map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => onMemberFilterChange(member.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        memberFilter === member.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span>{member.avatar}</span>
                      <span>{member.name}</span>
                    </button>
                  ))}
              </div>
            </div>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
