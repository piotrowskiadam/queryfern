import React from 'react';
import { ListDetailPage } from '../pages/ListDetailPage';
import { PublishReportButton } from './PublishReportButton';
import { ProjectScheduleButton } from './ProjectScheduleButton';
import { useAgencyAuth } from './AuthProvider';

export function AgencyListDetailPage() {
  const { role } = useAgencyAuth();
  const isAdmin = role === 'admin';
  return (
    <ListDetailPage
      headerActions={(list) => (
        <>
          {isAdmin ? <ProjectScheduleButton list={list} /> : null}
          <PublishReportButton list={list} />
        </>
      )}
    />
  );
}
