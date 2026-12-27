import { Navigate, useNavigate } from 'react-router';
import { MyDetailsForm, canEditDetails } from '../../components/StayFields.tsx';
import { useSession } from '../../session.tsx';

export function MyDetails() {
  const { user } = useSession();
  const navigate = useNavigate();
  if (!canEditDetails(user)) return <Navigate to="/" replace />;
  return <MyDetailsForm onDone={() => navigate('/')} />;
}
