import ChatContainer from './components/ChatContainer';
import Login from './components/Login';
import { useAuth } from './provider/authContext';

export default function App() {
    const { session } = useAuth();

    return (
        <main className={session ? 'app app--workspace' : 'app app--login'} dir="rtl">
            {session ? <ChatContainer session={session} key={session.user.id} /> : <Login />}
        </main>
    );
}
