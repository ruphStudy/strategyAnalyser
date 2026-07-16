import { ListItem, ListItemText } from '@mui/material';
import { Link } from 'react-router-dom';

export default function AnalysisHistoryMenuItem({ onClick }: { onClick?: () => void }) {
  return (
    <ListItem component={Link} to="/analysis-history" onClick={onClick}>
      <ListItemText primary="Analysis History" />
    </ListItem>
  );
}