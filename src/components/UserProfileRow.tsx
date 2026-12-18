import { PiUserCircleLight } from 'react-icons/pi';

export default function UserProfileRow({ user }: { user: { name: string; email?: string } }) {
    return (
        <div className="flex items-center w-full justify-start gap-2 min-w-0">
            <PiUserCircleLight size={60} className="opacity-60 shrink-0" />
            <div className="flex flex-col gap-1 min-w-0">
                <span className="text-xl font-medium truncate" dir="auto">{user.name}</span>
                {user.email && <span className="text-sm font-light truncate">{user.email}</span>}
            </div>
        </div>
    );
}
