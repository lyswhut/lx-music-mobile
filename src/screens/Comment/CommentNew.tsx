import { getNewComment } from './utils'
import List, { type CommentPageProps } from './components/List'

export default (props: CommentPageProps) => <List {...props} getComments={getNewComment} />
