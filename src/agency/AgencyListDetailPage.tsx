import React from 'react';
import { ListDetailPage } from '../pages/ListDetailPage';
import { PublishReportButton } from './PublishReportButton';

export function AgencyListDetailPage() {
  return <ListDetailPage headerActions={(list) => <PublishReportButton list={list} />} />;
}
