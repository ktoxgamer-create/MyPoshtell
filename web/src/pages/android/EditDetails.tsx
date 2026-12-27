import { Navigate, useNavigate } from 'react-router';
import { MyDetailsForm, canEditDetails } from '../../components/StayFields.tsx';
import { useSession } from '../../session.tsx';
import { AppBar } from './kit.tsx';

/** Opened from the profile and from "My Room" on the home page. */
export function EditDetails() {
  const { user } = useSession();
  const navigate = useNavigate();
  const back = () => navigate('/profile');
  if (!canEditDetails(user)) return <Navigate to="/profile" replace />;
  return (
    <>
      <AppBar title="Edit Details" onBack={back} />
      <main className="m-webpage">
        <MyDetailsForm onDone={back} />
      </main>
    </>
  );
}
