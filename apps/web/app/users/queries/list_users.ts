import type { ModelPaginatorContract } from '@adonisjs/lucid/types/model'

import { USERS_SORT_COLUMN, type SortDirection, type UsersSortBy } from '#users/enums/sort'
import User from '#auth/models/user'
import { escapeLike } from '#core/utils/escape_like'

export interface ListUsersFilters {
  q?: string
  roles?: string[]
  sort?: UsersSortBy
  order?: SortDirection
}

export interface ListUsersPagination {
  page: number
  perPage: number
}

/** Users with their roles, searched by name or email, filtered by role and sorted, one page at a time. */
export default class ListUsers {
  async handle(
    filters: ListUsersFilters = {},
    pag: ListUsersPagination = { page: 1, perPage: 10 }
  ): Promise<ModelPaginatorContract<User>> {
    const query = User.query().preload('roles')

    if (filters.q) {
      const term = `%${escapeLike(filters.q)}%`
      query.where((sub) => {
        sub.where('full_name', 'ilike', term).orWhere('email', 'ilike', term)
      })
    }

    if (filters.roles && filters.roles.length > 0) {
      query.whereHas('roles', (rolesQuery) => rolesQuery.whereIn('name', filters.roles!))
    }

    // Tiebreaker: without `id asc` a shared sorted value can swap pages between requests.
    if (filters.sort) {
      query.orderBy(USERS_SORT_COLUMN[filters.sort], filters.order ?? 'asc')
    } else {
      query.orderBy('created_at', 'desc')
    }
    query.orderBy('id', 'asc')

    const users = await query.clone().paginate(pag.page, pag.perPage)
    // Past the end, as when the only row of the last page was just deleted: the last one there is.
    if (users.currentPage <= users.lastPage) return users
    return query.paginate(users.lastPage, pag.perPage)
  }
}
