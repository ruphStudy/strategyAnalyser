import { ListItem, ListItemText } from '@mui/material';
import { Link } from 'react-router-dom';
import AnalysisHistoryMenuItem from './AnalysisHistoryMenuItem';

export default function AppNavigationItems({ onClick }: { onClick?: () => void }) {
  return (
    <>
      <ListItem component={Link} to="/" onClick={onClick}>
        <ListItemText primary="Dashboard" />
      </ListItem>
      <ListItem component={Link} to="/settings" onClick={onClick}>
        <ListItemText primary="Settings" />
      </ListItem>
      <AnalysisHistoryMenuItem onClick={onClick} />
      <ListItem component={Link} to="/reports" onClick={onClick}>
        <ListItemText primary="Reports" />
      </ListItem>
      <ListItem component={Link} to="/strategy-research" onClick={onClick}>
        <ListItemText primary="AI Strategy Research" />
      </ListItem>
      <ListItem component={Link} to="/strategy-research/history" onClick={onClick}>
        <ListItemText primary="Research History" />
      </ListItem>
      <ListItem component={Link} to="/strategy-research/library" onClick={onClick}>
        <ListItemText primary="Strategy Library" />
      </ListItem>
      <ListItem component={Link} to="/strategy-research/backtest" onClick={onClick}>
        <ListItemText primary="Backtest Report" />
      </ListItem>
      <ListItem component={Link} to="/strategy-research/evolution" onClick={onClick}>
        <ListItemText primary="Strategy Evolution" />
      </ListItem>
      <ListItem component={Link} to="/directional-trading" onClick={onClick}>
        <ListItemText primary="AI Directional Dashboard" />
      </ListItem>
      <ListItem component={Link} to="/directional-trading/settings" onClick={onClick}>
        <ListItemText primary="AI Directional Settings" />
      </ListItem>
      <ListItem component={Link} to="/directional-trading/analysis" onClick={onClick}>
        <ListItemText primary="Directional Analysis" />
      </ListItem>
      <ListItem component={Link} to="/directional-trading/reports" onClick={onClick}>
        <ListItemText primary="AI Directional Reports" />
      </ListItem>
    </>
  );
}