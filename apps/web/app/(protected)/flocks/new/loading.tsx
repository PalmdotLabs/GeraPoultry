import {
  FlockLoading,
  FlockPageHeading,
} from '@/components/admin/flock-workspace';

export default function Loading() {
  return (
    <div className="flock-workspace">
      <FlockPageHeading register />
      <FlockLoading label="Loading registration" />
    </div>
  );
}
